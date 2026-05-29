import { beforeEach, describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { db, enqueueMutation } from "@/lib/offline-db";
import { assertPesoCausality, validatePesoEnqueue } from "@/lib/peso/peso-queue";
import { PESO_COMPACTION_ALLOWED, isPesoProcedure } from "@/lib/peso/peso-operation-model";
import { compactPendingOperations } from "@/lib/queue-compaction";

describe("peso queue", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it("isPesoProcedure identifica pesagens", () => {
    expect(isPesoProcedure("pesagens.criar")).toBe(true);
    expect(isPesoProcedure("animais.criar")).toBe(false);
  });

  it("pesagens não podem compactar", () => {
    expect(PESO_COMPACTION_ALLOWED).toBe(false);
  });

  it("validatePesoEnqueue bloqueia sem animal_id", async () => {
    const r = await validatePesoEnqueue({ peso: 400, data: "2026-05-19" }, "pesagens.criar");
    expect(r.ok).toBe(false);
  });

  it("validatePesoEnqueue bloqueia duplicata na fila", async () => {
    const payload = {
      fazenda_id: "f1",
      animal_id: "uuid-1",
      data: "2026-05-19",
      peso: 420,
    };
    await enqueueMutation("pesagens.criar", payload, {
      fazendaId: "f1",
      operationId: "op-1",
    });
    const dup = await validatePesoEnqueue(payload, "pesagens.criar");
    expect(dup.ok).toBe(false);
  });

  it("compactPendingOperations não remove pesagens", async () => {
    await enqueueMutation(
      "pesagens.criar",
      { fazenda_id: "f1", animal_id: "a1", data: "2026-05-19", peso: 400 },
      { fazendaId: "f1", operationId: "p1" },
    );
    await enqueueMutation(
      "pesagens.criar",
      { fazenda_id: "f1", animal_id: "a1", data: "2026-05-20", peso: 410 },
      { fazendaId: "f1", operationId: "p2" },
    );
    const { removed } = await compactPendingOperations();
    expect(removed).toBe(0);
    expect(await db.pendingMutations.count()).toBe(2);
  });

  it("assertPesoCausality detecta órfão irreparável", async () => {
    await enqueueMutation(
      "pesagens.criar",
      { fazenda_id: "f1", animal_id: "local-orphan", data: "2026-05-19", peso: 400 },
      { fazendaId: "f1", operationId: "orphan-1" },
    );
    const v = await assertPesoCausality();
    expect(v?.code).toBe("orphan_animal");
  });
});
