import { beforeEach, describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { db, enqueueMutation } from "@/lib/offline-db";
import { compactPendingOperations } from "@/lib/queue-compaction";

describe("queue-compaction", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it("compacta múltiplos animais.atualizar no mesmo id", async () => {
    const fazendaId = "f-compact";
    const animalId = "a-1";
    await enqueueMutation(
      "animais.atualizar",
      { id: animalId, patch: { observacao: "a" }, fazenda_id: fazendaId },
      { fazendaId, operationId: "op-1", baseUpdatedAt: "2026-01-01T00:00:00Z" },
    );
    await enqueueMutation(
      "animais.atualizar",
      { id: animalId, patch: { observacao: "b" }, fazenda_id: fazendaId },
      { fazendaId, operationId: "op-2", baseUpdatedAt: "2026-01-01T00:00:00Z" },
    );
    await enqueueMutation(
      "animais.atualizar",
      { id: animalId, patch: { observacao: "final" }, fazenda_id: fazendaId },
      { fazendaId, operationId: "op-3", baseUpdatedAt: "2026-01-01T00:00:00Z" },
    );

    const { removed } = await compactPendingOperations();
    expect(removed).toBe(2);
    const left = await db.pendingMutations.toArray();
    expect(left).toHaveLength(1);
    const patch = (left[0].payload as { patch: { observacao: string } }).patch;
    expect(patch.observacao).toBe("final");
  });

  it("não compacta pesagens", async () => {
    const fazendaId = "f-pes";
    await enqueueMutation(
      "pesagens.criar",
      { fazenda_id: fazendaId, animal_id: "x", peso: 100, data: "2026-05-19" },
      { fazendaId },
    );
    await enqueueMutation(
      "pesagens.criar",
      { fazenda_id: fazendaId, animal_id: "x", peso: 101, data: "2026-05-19" },
      { fazendaId },
    );
    const { removed } = await compactPendingOperations();
    expect(removed).toBe(0);
    expect(await db.pendingMutations.count()).toBe(2);
  });
});
