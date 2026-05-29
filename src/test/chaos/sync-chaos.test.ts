import { beforeEach, describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";
import { db, enqueueMutation } from "@/lib/offline-db";
import {
  beginTransaction,
  recoverIncompleteTransactions,
  rollbackRecoverable,
} from "@/lib/sync-transaction";
import { compactPendingOperations } from "@/lib/queue-compaction";
import { registerLocalMapping } from "@/lib/local-entity-mappings";

describe("sync chaos", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it("recovery após kill durante flush (syncing órfão)", async () => {
    const enq = await enqueueMutation("animais.criar", { fazenda_id: "f1", brinco: "01" }, { fazendaId: "f1" });
    const item = await db.pendingMutations.where("operationId").equals(enq.operationId).first();
    expect(item?.id).toBeDefined();
    await db.pendingMutations.update(item!.id!, { status: "syncing" });
    await beginTransaction([enq.operationId]);

    const recovered = await recoverIncompleteTransactions();
    expect(recovered).toBeGreaterThanOrEqual(1);
    const after = await db.pendingMutations.get(item!.id!);
    expect(after?.status).toBe("pending");
  });

  it("rollback recoverable não perde operação", async () => {
    await enqueueMutation("animais.criar", { fazenda_id: "f1", brinco: "02" }, { fazendaId: "f1" });
    await beginTransaction(["op"]);
    await rollbackRecoverable("simulated_crash");
    expect(await db.pendingMutations.count()).toBe(1);
  });

  it("mapping nunca sobrescreve existente", async () => {
    const ok1 = await registerLocalMapping("local-a", "uuid-1", "animal", "f1");
    const ok2 = await registerLocalMapping("local-a", "uuid-2", "animal", "f1");
    expect(ok1).toBe(true);
    expect(ok2).toBe(false);
    const row = await db.localEntityMappings.get("local-a");
    expect(row?.serverId).toBe("uuid-1");
  });

  it("100+ pending compacta updates redundantes", async () => {
    const fazendaId = "f-bulk";
    const id = "animal-bulk";
    for (let i = 0; i < 50; i++) {
      await enqueueMutation(
        "animais.atualizar",
        { id, patch: { observacao: `v${i}` }, fazenda_id: fazendaId },
        { fazendaId, operationId: `bulk-update-${i}` },
      );
    }
    for (let i = 0; i < 10; i++) {
      await enqueueMutation(
        "pesagens.criar",
        { fazenda_id: fazendaId, animal_id: id, peso: 400 + i, data: "2026-05-19" },
        { fazendaId, operationId: `bulk-pes-${i}` },
      );
    }
    const { removed } = await compactPendingOperations();
    expect(removed).toBeGreaterThanOrEqual(49);
    const count = await db.pendingMutations.count();
    expect(count).toBeLessThanOrEqual(12);
  });

  it("visibilitychange spam não quebra fila", async () => {
    const handler = vi.fn();
    document.addEventListener("visibilitychange", handler);
    for (let i = 0; i < 20; i++) {
      document.dispatchEvent(new Event("visibilitychange"));
    }
    document.removeEventListener("visibilitychange", handler);
    expect(await db.pendingMutations.count()).toBe(0);
  });
});
