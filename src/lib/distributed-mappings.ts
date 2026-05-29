import { supabase } from "@/integrations/supabase/client";
import { getDeviceId } from "@/lib/sync-device";
import { registerLocalMapping, type LocalEntityType } from "@/lib/local-entity-mappings";
import { getSyncMeta, setSyncMeta } from "@/lib/offline-db";
import { emitSyncEvent } from "@/lib/sync-observability";
import {
  enterReconcilingPhase,
  getSyncState,
  refreshSyncStateFromQueue,
} from "@/lib/sync-state-machine";

export type OfflineIdMappingRow = {
  id: string;
  fazenda_id: string;
  entity_type: string;
  local_id: string;
  server_id: string;
  device_id: string;
  created_at: string;
};

const HYDRATE_KEY = "lastMappingHydrateAt";

/** Publica mapping no servidor — nunca sobrescreve existente. */
export async function publishMapping(
  fazendaId: string,
  entityType: LocalEntityType,
  localId: string,
  serverId: string,
): Promise<boolean> {
  if (!fazendaId || !localId || !serverId || localId === serverId) return false;

  await registerLocalMapping(localId, serverId, entityType, fazendaId);

  const { error } = await supabase.from("offline_id_mappings").upsert(
    {
      fazenda_id: fazendaId,
      entity_type: entityType,
      local_id: localId,
      server_id: serverId,
      device_id: getDeviceId(),
    },
    { onConflict: "fazenda_id,entity_type,local_id", ignoreDuplicates: true },
  );

  if (error) {
    if (String(error.message).includes("duplicate") || error.code === "23505") {
      emitSyncEvent("duplicate_mapping_blocked", { fazendaId, entityType });
      return false;
    }
    return false;
  }

  return true;
}

export async function fetchMappingsSince(
  fazendaId: string,
  sinceIso: string,
): Promise<OfflineIdMappingRow[]> {
  const { data, error } = await supabase
    .from("offline_id_mappings")
    .select("*")
    .eq("fazenda_id", fazendaId)
    .gt("created_at", sinceIso)
    .order("created_at", { ascending: true });

  if (error || !data) return [];
  return data as OfflineIdMappingRow[];
}

/** Hidrata mappings distribuídos no IndexedDB local antes do flush. */
export async function hydrateMappingsOnBoot(fazendaId: string): Promise<number> {
  if (!fazendaId || typeof navigator === "undefined" || !navigator.onLine) return 0;

  const sinceMs = (await getSyncMeta<number>(`${HYDRATE_KEY}:${fazendaId}`)) ?? 0;
  const sinceIso = new Date(sinceMs || 0).toISOString();

  const rows = await fetchMappingsSince(fazendaId, sinceIso);
  let applied = 0;

  const needsReconciling = rows.length > 0 && getSyncState().state !== "FLUSHING";
  if (needsReconciling) {
    await enterReconcilingPhase("distributed_mapping_hydrate");
  }

  for (const row of rows) {
    const type = row.entity_type as LocalEntityType;
    const created = await registerLocalMapping(row.local_id, row.server_id, type, fazendaId);
    if (created) applied++;
  }

  await setSyncMeta(`${HYDRATE_KEY}:${fazendaId}`, Date.now());

  if (applied > 0) {
    emitSyncEvent("distributed_mapping_applied", { fazendaId, queueSize: applied });
  }
  if (rows.length > 0) {
    emitSyncEvent("distributed_mapping_loaded", { fazendaId, queueSize: rows.length });
  }

  if (needsReconciling) {
    await refreshSyncStateFromQueue("distributed_mapping_hydrate_finished");
  }

  return applied;
}
