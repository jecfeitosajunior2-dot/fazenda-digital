import { describe, it, expect, beforeEach } from "vitest";
import "fake-indexeddb/auto";
import { db, enqueueMutation } from "@/lib/offline-db";
import { buildOperationId, makeLocalTempId } from "@/lib/idempotency";
import {
  onEntityReconciled,
  reconcilePendingMutations,
  remapLocalIdsInPayload,
} from "@/lib/reconciliation-engine";
import { getServerIdForLocal, registerLocalMapping } from "@/lib/local-entity-mappings";

describe("reconciliation engine", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it("remapLocalIdsInPayload substitui animal_id", () => {
    const localAnimal = "local-animal-abc";
    const serverAnimal = "uuid-server-1";
    const map = new Map([[localAnimal, serverAnimal]]);
    const out = remapLocalIdsInPayload(
      { animal_id: localAnimal, peso: 400, fazenda_id: "f1" },
      map,
    );
    expect(out.animal_id).toBe(serverAnimal);
  });

  it("onEntityReconciled atualiza fila de pesagens pendentes", async () => {
    const fazendaId = "faz-1";
    const localAnimal = makeLocalTempId("animal", "op-animal-1");
    const serverAnimal = "550e8400-e29b-41d4-a716-446655440000";

    await enqueueMutation(
      "pesagens.criar",
      {
        fazenda_id: fazendaId,
        animal_id: localAnimal,
        _brinco: "42",
        data: "2024-06-01",
        peso: 380,
      },
      { fazendaId },
    );

    const { pendingUpdated } = await onEntityReconciled(
      "animal",
      localAnimal,
      serverAnimal,
      fazendaId,
    );
    expect(pendingUpdated).toBe(1);

    const pending = await db.pendingMutations.toArray();
    expect(pending[0].payload).toMatchObject({ animal_id: serverAnimal });

    const mapped = await getServerIdForLocal(localAnimal);
    expect(mapped).toBe(serverAnimal);
  });

  it("reconcilePendingMutations é idempotente", async () => {
    const map = new Map([["local-a", "srv-a"]]);
    await enqueueMutation(
      "pesagens.criar",
      { fazenda_id: "f1", animal_id: "local-a", peso: 1, data: "2024-01-01" },
      { fazendaId: "f1" },
    );
    const n1 = await reconcilePendingMutations(map);
    const n2 = await reconcilePendingMutations(map);
    expect(n1).toBe(1);
    expect(n2).toBe(0);
  });
});

describe("animal + pesagem offline flow", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it("operationIds determinísticos para mesmo animal", () => {
    const fazendaId = "f1";
    const insert = { brinco: "100", fazenda_id: fazendaId };
    const op1 = buildOperationId("animais.criar", fazendaId, insert);
    const op2 = buildOperationId("animais.criar", fazendaId, insert);
    expect(op1).toBe(op2);
    const temp = makeLocalTempId("animal", op1);
    expect(temp.startsWith("local-animal-")).toBe(true);
  });
});
