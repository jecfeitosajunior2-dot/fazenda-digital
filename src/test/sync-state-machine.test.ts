import { beforeEach, describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";
import { db, enqueueMutation } from "@/lib/offline-db";
import {
  assertValidTransition,
  canStartFlush,
  exportSyncStateHistory,
  getSyncState,
  isOfflineReadAllowed,
  refreshSyncStateFromQueue,
  transitionSyncState,
} from "@/lib/sync-state-machine";
import { recoverIncompleteTransactions } from "@/lib/sync-transaction";
import { processReconciliationQueue } from "@/lib/reconciliation-engine";

describe("sync-state-machine", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await transitionSyncState("IDLE", "test_reset");
  });

  it("assertValidTransition rejeita transição inválida", () => {
    expect(assertValidTransition("HEALTHY", "RECOVERING")).toBe(true);
    expect(assertValidTransition("OFFLINE", "FLUSHING")).toBe(false);
  });

  it("nunca permite FLUSHING paralelo", async () => {
    await transitionSyncState("FLUSHING", "flush_a");
    const second = await transitionSyncState("FLUSHING", "flush_b");
    expect(second).toBe(false);
    expect(getSyncState().state).toBe("FLUSHING");
    expect(canStartFlush()).toBe(false);
  });

  it("nunca permite HEALTHY com pending operations", async () => {
    await enqueueMutation("animais.criar", { fazenda_id: "f1", brinco: "1" }, { fazendaId: "f1" });
    const ok = await transitionSyncState("HEALTHY", "should_fail");
    expect(ok).toBe(false);
    await refreshSyncStateFromQueue("derive");
    expect(getSyncState().state).toBe("PENDING");
  });

  it("RECOVERING bloqueia flush", async () => {
    await transitionSyncState("RECOVERING", "recovery");
    expect(canStartFlush()).toBe(false);
    const blocked = await transitionSyncState("FLUSHING", "during_recovery");
    expect(blocked).toBe(false);
  });

  it("CONFLICT não bloqueia leitura offline", async () => {
    await transitionSyncState("CONFLICT", "test_conflict");
    expect(isOfflineReadAllowed()).toBe(true);
  });

  it("duplicate transition spam é idempotente", async () => {
    await transitionSyncState("PENDING", "once");
    const a = await transitionSyncState("PENDING", "spam_1");
    const b = await transitionSyncState("PENDING", "spam_2");
    expect(a).toBe(true);
    expect(b).toBe(true);
    const { history } = await exportSyncStateHistory();
    const pendingEntries = history.filter((h) => h.to === "PENDING");
    expect(pendingEntries.length).toBeLessThanOrEqual(2);
  });

  it("app kill during RECOVERING retoma para pending", async () => {
    const enq = await enqueueMutation("animais.criar", { fazenda_id: "f1", brinco: "9" }, { fazendaId: "f1" });
    const item = await db.pendingMutations.where("operationId").equals(enq.operationId).first();
    await db.pendingMutations.update(item!.id!, { status: "syncing" });

    const recovered = await recoverIncompleteTransactions();
    expect(recovered).toBeGreaterThanOrEqual(1);
    expect(["PENDING", "RECOVERING", "IDLE", "DEGRADED"]).toContain(getSyncState().state);
    const row = await db.pendingMutations.get(item!.id!);
    expect(row?.status).toBe("pending");
  });

  it("flush while RECONCILING é bloqueado", async () => {
    await transitionSyncState("RECONCILING", "mapping");
    expect(canStartFlush()).toBe(false);
    const flush = await transitionSyncState("FLUSHING", "blocked");
    expect(flush).toBe(false);
  });

  it("reconnect storm mantém um único FLUSHING", async () => {
    await transitionSyncState("PENDING", "storm_1");
    const first = await transitionSyncState("FLUSHING", "storm_flush_1");
    const second = await transitionSyncState("FLUSHING", "storm_flush_2");
    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(getSyncState().state).toBe("FLUSHING");
  });

  it("processReconciliationQueue retorna FLUSHING após sub-fase", async () => {
    await db.reconciliationQueue.put({
      localId: "local-x",
      serverId: "uuid-x",
      entityType: "animal",
      fazendaId: "f1",
      criadoEm: Date.now(),
    });
    await transitionSyncState("FLUSHING", "parent_flush");
    await processReconciliationQueue();
    expect(getSyncState().state).toBe("FLUSHING");
  });

  it("visibilitychange spam não corrompe estado", () => {
    for (let i = 0; i < 30; i++) {
      document.dispatchEvent(new Event("visibilitychange"));
    }
    expect(getSyncState().state).toBeTruthy();
  });
});
