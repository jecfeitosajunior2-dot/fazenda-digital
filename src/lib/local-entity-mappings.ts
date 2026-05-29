import { db } from "@/lib/offline-db";
import { emitSyncEvent } from "@/lib/sync-observability";

export type LocalEntityType = "animal" | "lote" | "venda" | "custo" | "pesagem";

export interface LocalEntityMapping {
  localId: string;
  serverId: string;
  entityType: LocalEntityType;
  fazendaId?: string;
  syncedAt: number;
}

export type ReconcileQueueItem = {
  id?: number;
  localId: string;
  serverId: string;
  entityType: LocalEntityType;
  fazendaId: string;
  criadoEm: number;
};

/** Registra mapping local → servidor. Nunca sobrescreve mapping existente. */
export async function registerLocalMapping(
  localId: string,
  serverId: string,
  entityType: LocalEntityType,
  fazendaId?: string,
): Promise<boolean> {
  if (!localId || !serverId || localId === serverId) return false;

  const existing = await db.localEntityMappings.get(localId);
  if (existing) {
    if (existing.serverId !== serverId) {
      emitSyncEvent("duplicate_mapping_blocked", {
        fazendaId: fazendaId ?? "",
        reason: "local_id_collision",
      });
    }
    return false;
  }

  await db.localEntityMappings.put({
    localId,
    serverId,
    entityType,
    fazendaId,
    syncedAt: Date.now(),
  });
  return true;
}

export async function getServerIdForLocal(localId: string): Promise<string | null> {
  const row = await db.localEntityMappings.get(localId);
  return row?.serverId ?? null;
}

export async function resolveLocalId(id: string): Promise<string> {
  if (!id.startsWith("local-")) return id;
  const server = await getServerIdForLocal(id);
  return server ?? id;
}

export async function listMappings(fazendaId?: string): Promise<LocalEntityMapping[]> {
  if (fazendaId) {
    return db.localEntityMappings.where("fazendaId").equals(fazendaId).toArray();
  }
  return db.localEntityMappings.toArray();
}

export async function exportMappings(): Promise<LocalEntityMapping[]> {
  return db.localEntityMappings.toArray();
}
