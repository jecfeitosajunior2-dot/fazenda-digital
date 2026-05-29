import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import { db, enqueueMutation, findPendingByOperationId, retryQueueItem } from "@/lib/offline-db";
import { buildOperationId } from "@/lib/idempotency";

describe("offline queue idempotency", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it("dedupes duplicate enqueue by operationId", async () => {
    const fazendaId = "f1";
    const payload = { fazenda_id: fazendaId, brinco: "42", sexo: "macho", categoria: "Boi" };
    const operationId = buildOperationId("animais.criar", fazendaId, payload);
    const first = await enqueueMutation("animais.criar", payload, { fazendaId, operationId });
    const second = await enqueueMutation("animais.criar", payload, { fazendaId, operationId });
    expect(first.deduped).toBe(false);
    expect(second.deduped).toBe(true);
    const count = await db.pendingMutations.count();
    expect(count).toBe(1);
  });

  it("retry resets failed item to pending", async () => {
    const fazendaId = "f1";
    const payload = { fazenda_id: fazendaId, brinco: "99" };
    const enq = await enqueueMutation("animais.criar", payload, { fazendaId });
    const row = await findPendingByOperationId(enq.operationId);
    expect(row?.id).toBeDefined();
    await db.pendingMutations.update(row!.id!, {
      tentativas: 5,
      status: "failed",
      ultimoErro: "network",
    });
    await retryQueueItem(row!.id!);
    const updated = await db.pendingMutations.get(row!.id!);
    expect(updated?.status).toBe("pending");
    expect(updated?.tentativas).toBe(0);
    expect(updated?.ultimoErro).toBeUndefined();
  });
});
