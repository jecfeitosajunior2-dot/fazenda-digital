import { db, listPendingMutations, type PendingMutation } from "@/lib/offline-db";
import { isLocalTempId } from "@/lib/idempotency";
import { getServerIdForLocal } from "@/lib/local-entity-mappings";
import { emitSyncEvent } from "@/lib/sync-observability";
import {
  buildPesoCausalKey,
  isPesoProcedure,
  type PesoCausalMeta,
} from "@/lib/peso/peso-operation-model";

export type PesoCausalityViolation = {
  code: "orphan_animal" | "missing_payload" | "reorder_risk" | "invalid_procedure";
  message: string;
  operationId?: string;
};

function extractPesoMeta(item: PendingMutation): PesoCausalMeta | null {
  const p = item.payload as Record<string, unknown> | undefined;
  if (!p) return null;
  const animalId = String(p.animal_id ?? "");
  const peso = Number(p.peso);
  const data = String(p.data ?? "");
  if (!animalId || !data || !Number.isFinite(peso)) return null;
  return {
    animalId,
    brinco: String(p._brinco ?? ""),
    data,
    peso,
    operationId: item.operationId,
    enqueuedAt: item.criadoEm,
  };
}

/** Garante ordem causal e ausência de órfãos antes do flush. */
export async function assertPesoCausality(): Promise<PesoCausalityViolation | null> {
  const itens = (await listPendingMutations())
    .filter((i) => isPesoProcedure(i.procedure))
    .sort((a, b) => a.criadoEm - b.criadoEm);

  let lastAnimal: string | null = null;
  let lastOrder = 0;

  for (const item of itens) {
    const meta = extractPesoMeta(item);
    if (!meta) {
      return {
        code: "missing_payload",
        message: "payload de pesagem incompleto",
        operationId: item.operationId,
      };
    }

    if (isLocalTempId(meta.animalId)) {
      const mapped = await getServerIdForLocal(meta.animalId);
      if (!mapped) {
        const waiting = String(item.ultimoErro ?? "").includes("Aguardando");
        if (!waiting) {
          emitSyncEvent("peso_orphan_prevented", {
            operationId: item.operationId,
            reason: "unmapped_local_animal",
          });
          return {
            code: "orphan_animal",
            message: `animal local sem mapping: ${meta.animalId}`,
            operationId: item.operationId,
          };
        }
      }
    }

    if (lastAnimal && meta.animalId === lastAnimal && item.criadoEm < lastOrder) {
      return {
        code: "reorder_risk",
        message: "ordem causal de pesagens comprometida",
        operationId: item.operationId,
      };
    }
    lastAnimal = meta.animalId;
    lastOrder = item.criadoEm;
  }

  return null;
}

/** Valida enqueue — nunca enfileira pesagem sem animal referenciado. */
export async function validatePesoEnqueue(
  payload: Record<string, unknown>,
  procedure: string,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!isPesoProcedure(procedure)) return { ok: true };

  const animalId = String(payload.animal_id ?? "");
  if (!animalId) {
    emitSyncEvent("peso_orphan_prevented", { reason: "missing_animal_id" });
    return { ok: false, reason: "Pesagem exige animal vinculado." };
  }

  if (isLocalTempId(animalId) && !payload._brinco && !payload._localAnimalId) {
    return { ok: false, reason: "Pesagem offline exige brinco para reconciliação." };
  }

  const peso = Number(payload.peso);
  if (!Number.isFinite(peso) || peso <= 0) {
    return { ok: false, reason: "Peso inválido." };
  }

  const dupKey = buildPesoCausalKey({
    animalId,
    data: String(payload.data ?? ""),
    peso,
    enqueuedAt: Date.now(),
  });

  const pending = await db.pendingMutations.toArray();
  const duplicate = pending.find((item) => {
    if (!isPesoProcedure(item.procedure)) return false;
    const m = extractPesoMeta(item);
    return m && buildPesoCausalKey(m) === dupKey;
  });

  if (duplicate) {
    emitSyncEvent("peso_replay_blocked", { operationId: duplicate.operationId });
    return { ok: false, reason: "Pesagem idêntica já está na fila." };
  }

  return { ok: true };
}

export async function listPesoPendingMutations(): Promise<PendingMutation[]> {
  return (await listPendingMutations())
    .filter((i) => isPesoProcedure(i.procedure))
    .sort((a, b) => a.criadoEm - b.criadoEm);
}

export function emitPesoSyncStarted(queueSize: number): void {
  emitSyncEvent("peso_sync_started", { queueSize });
}

export function emitPesoSyncCompleted(enviadas: number): void {
  emitSyncEvent("peso_sync_completed", { enviadas });
}
