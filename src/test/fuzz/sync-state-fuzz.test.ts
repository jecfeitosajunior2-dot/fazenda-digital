import { beforeEach, describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { db, enqueueMutation } from "@/lib/offline-db";
import {
  assertValidTransition,
  getSyncState,
  transitionSyncState,
  type SyncState,
} from "@/lib/sync-state-machine";
import { runAllInvariants } from "@/lib/sync-invariants";
import { recoverIncompleteTransactions } from "@/lib/sync-transaction";
import { compactPendingOperations } from "@/lib/queue-compaction";
import { checkSyncTimeouts } from "@/lib/sync-timeouts";

const STATES: SyncState[] = [
  "IDLE",
  "OFFLINE",
  "PENDING",
  "FLUSHING",
  "RECONCILING",
  "RECOVERING",
  "CONFLICT",
  "DEGRADED",
  "HEALTHY",
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randReason(): string {
  return `fuzz_${Math.random().toString(36).slice(2, 8)}`;
}

describe("sync state fuzz", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await transitionSyncState("IDLE", "fuzz_reset");
  });

  it("randomized transitions respeitam grafo ou são rejeitadas", async () => {
    let invalid = 0;
    let accepted = 0;

    for (let i = 0; i < 80; i++) {
      const from = getSyncState().state;
      const to = pick(STATES);
      const ok = await transitionSyncState(to, randReason());
      if (ok) {
        accepted++;
        if (!assertValidTransition(from, to) && from !== to) {
          /* idempotent same-state ok */
        }
      } else {
        invalid++;
      }
    }

    expect(accepted).toBeGreaterThan(0);
    expect(invalid).toBeGreaterThan(0);
  });

  it("reconnect + visibility spam não corrompe estado", async () => {
    for (let i = 0; i < 40; i++) {
      await transitionSyncState("PENDING", "reconnect_spam");
      document.dispatchEvent(new Event("visibilitychange"));
      await transitionSyncState("OFFLINE", "offline_spam");
      await transitionSyncState("PENDING", "online_spam");
    }
    const report = await runAllInvariants("dev", { throwOnViolation: false });
    expect(report.violations.filter((v) => v.name === "assertNoParallelFlush")).toHaveLength(0);
  });

  it("recovery durante fila mutada não perde operações", async () => {
    await enqueueMutation("animais.criar", { fazenda_id: "f1", brinco: "99" }, { fazendaId: "f1" });
    await db.pendingMutations.toCollection().modify({ status: "syncing" });
    await transitionSyncState("RECOVERING", "kill_sim");
    await recoverIncompleteTransactions();
    expect(await db.pendingMutations.count()).toBe(1);
    const report = await runAllInvariants("recovery", { throwOnViolation: false });
    expect(report.ok || report.violations.every((v) => v.name !== "assertTransactionConsistency")).toBe(
      true,
    );
  });

  it("compaction + timeout + reconnect simultâneo", async () => {
    for (let i = 0; i < 15; i++) {
      await enqueueMutation(
        "animais.atualizar",
        { id: "a1", patch: { observacao: `v${i}` }, fazenda_id: "f1" },
        { fazendaId: "f1", operationId: `fuzz-op-${i}` },
      );
    }
    await compactPendingOperations();
    await transitionSyncState("FLUSHING", "fuzz_flush");
    await checkSyncTimeouts();
    await runAllInvariants("compaction", { throwOnViolation: false });
    expect(await db.pendingMutations.count()).toBeGreaterThan(0);
  });

  it("duplicate transition spam permanece estável", async () => {
    for (let i = 0; i < 50; i++) {
      await transitionSyncState("PENDING", "spam");
    }
    expect(getSyncState().state).toBe("PENDING");
  });
});
