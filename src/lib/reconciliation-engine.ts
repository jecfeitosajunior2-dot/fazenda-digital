import { isLocalTempId } from "@/lib/idempotency";
import { db } from "@/lib/offline-db";
import {
  getServerIdForLocal,
  registerLocalMapping,
  type LocalEntityType,
  type ReconcileQueueItem,
} from "@/lib/local-entity-mappings";
import { readFazendaSnapshotCache, writeFazendaSnapshotCache } from "@/lib/offline-cache";
import { publishMapping } from "@/lib/distributed-mappings";
import { emitSyncEvent } from "@/lib/sync-observability";
import {
  enterReconcilingPhase,
  getSyncState,
  leaveReconcilingPhase,
  refreshSyncStateFromQueue,
} from "@/lib/sync-state-machine";
import { runAllInvariants } from "@/lib/sync-invariants";
import { recordMetric } from "@/lib/sync-metrics";
import type { FazendaLocalData } from "@/lib/local-store";

export const RECONCILE_EVENT = "fazenda-digital-reconciled";

const ANIMAL_ID_FIELDS = ["animal_id", "matriz_id", "id"] as const;

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** Substitui referências local-* por UUID no payload (sem alterar operationId). */
export function remapLocalIdsInPayload(
  payload: Record<string, unknown>,
  map: Map<string, string>,
): Record<string, unknown> {
  const next = { ...payload };
  for (const key of ANIMAL_ID_FIELDS) {
    const val = next[key];
    if (typeof val === "string" && map.has(val)) {
      next[key] = map.get(val);
    }
  }
  const patch = next.patch;
  if (isRecord(patch)) {
    const patchNext = { ...patch };
    for (const key of ANIMAL_ID_FIELDS) {
      const val = patchNext[key];
      if (typeof val === "string" && map.has(val)) {
        patchNext[key] = map.get(val);
      }
    }
    next.patch = patchNext;
  }
  return next;
}

/** Atualiza fila pendente após mapeamento local → servidor. */
export async function reconcilePendingMutations(map: Map<string, string>): Promise<number> {
  if (map.size === 0) return 0;
  let updated = 0;
  const itens = await db.pendingMutations.toArray();
  for (const item of itens) {
    if (!isRecord(item.payload)) continue;
    const remapped = remapLocalIdsInPayload(item.payload, map);
    if (JSON.stringify(remapped) !== JSON.stringify(item.payload)) {
      await db.pendingMutations.update(item.id!, { payload: remapped });
      updated++;
    }
  }
  return updated;
}

/** Atualiza snapshot em cache (animais + pesagens). */
export async function reconcileSnapshotCache(
  fazendaId: string,
  map: Map<string, string>,
): Promise<boolean> {
  const cached = await readFazendaSnapshotCache(fazendaId);
  if (!cached) return false;

  let changed = false;
  const animais = cached.animais.map((a) => {
    const serverId = map.get(a.id);
    if (!serverId) return a;
    changed = true;
    return {
      ...a,
      id: serverId,
      syncStatus: "synced" as const,
    };
  });

  const pesagens = cached.pesagens.map((p) => {
    const serverAnimal = map.get(p.animal_id);
    if (!serverAnimal) return p;
    changed = true;
    return { ...p, animal_id: serverAnimal };
  });

  if (!changed) return false;

  const next: FazendaLocalData = { ...cached, animais, pesagens };
  await writeFazendaSnapshotCache(fazendaId, next);
  return true;
}

export async function enqueueReconciliation(
  localId: string,
  serverId: string,
  entityType: LocalEntityType,
  fazendaId: string,
): Promise<void> {
  const existing = await db.reconciliationQueue
    .where("localId")
    .equals(localId)
    .first();
  if (existing?.serverId === serverId) return;
  await db.reconciliationQueue.put({
    localId,
    serverId,
    entityType,
    fazendaId,
    criadoEm: Date.now(),
  });
}

/** Pipeline completo após animal (ou outra entidade) sincronizado. */
export async function onEntityReconciled(
  entityType: LocalEntityType,
  localId: string,
  serverId: string,
  fazendaId: string,
): Promise<{ pendingUpdated: number; cacheUpdated: boolean }> {
  if (!isLocalTempId(localId)) return { pendingUpdated: 0, cacheUpdated: false };

  await registerLocalMapping(localId, serverId, entityType, fazendaId);
  void publishMapping(fazendaId, entityType, localId, serverId);

  const map = new Map<string, string>([[localId, serverId]]);

  const pendingUpdated = await reconcilePendingMutations(map);
  const cacheUpdated = await reconcileSnapshotCache(fazendaId, map);

  await db.reconciliationQueue.where("localId").equals(localId).delete();

  emitSyncEvent("recovery_applied", {
    reason: "entity_reconciled",
    procedure: entityType,
    fazendaId,
    queueSize: pendingUpdated,
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(RECONCILE_EVENT, {
        detail: { fazendaId, localId, serverId, entityType },
      }),
    );
  }

  return { pendingUpdated, cacheUpdated };
}

/** Processa itens na fila de reconciliação (recovery após crash). */
export async function processReconciliationQueue(): Promise<number> {
  const items = await db.reconciliationQueue.toArray();
  if (items.length === 0) return 0;

  const wasFlushing = getSyncState().state === "FLUSHING";
  await enterReconcilingPhase("reconciliation_queue");

  const reconcileStarted = Date.now();
  try {
    let done = 0;
    for (const item of items) {
      await onEntityReconciled(item.entityType, item.localId, item.serverId, item.fazendaId);
      done++;
    }
    void recordMetric("reconciliationLatency", Date.now() - reconcileStarted);
    await runAllInvariants("reconciliation").catch(() => undefined);
    return done;
  } finally {
    if (wasFlushing) {
      await leaveReconcilingPhase("reconciliation_queue_resume_flush");
    } else {
      await refreshSyncStateFromQueue("reconciliation_queue_finished");
    }
  }
}

/** Resolve animal_id em payload antes do flush (usa mapping + brinco). */
export async function resolveAnimalIdForPayload(
  payload: Record<string, unknown>,
): Promise<string | null> {
  const raw = String(payload.animal_id ?? "");
  if (!raw) return null;
  if (!isLocalTempId(raw)) return raw;

  const mapped = await getServerIdForLocal(raw);
  if (mapped) return mapped;

  const brinco = String(payload._brinco ?? "").trim();
  const fazendaId = String(payload.fazenda_id ?? "");
  if (brinco && fazendaId) {
    const { supabase } = await import("@/integrations/supabase/client");
    const variacoes = Array.from(
      new Set([brinco, brinco.padStart(4, "0"), brinco.replace(/^0+/, "")]),
    );
    const { data } = await supabase
      .from("animais")
      .select("id")
      .eq("fazenda_id", fazendaId)
      .in("brinco", variacoes)
      .limit(1);
    const found = data?.[0]?.id;
    if (found) {
      await registerLocalMapping(raw, found, "animal", fazendaId);
      return found;
    }
  }

  return null;
}
