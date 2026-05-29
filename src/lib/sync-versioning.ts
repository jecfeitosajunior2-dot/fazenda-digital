import { supabase } from "@/integrations/supabase/client";
import { stableHash } from "@/lib/idempotency";
import { compareUpdatedAt } from "@/lib/sync-types";
import { emitSyncEvent } from "@/lib/sync-observability";

export type BaseSnapshot = {
  baseUpdatedAt: string | null;
  baseVersion: string;
};

export type StaleMutationResult = {
  stale: boolean;
  reason?: "updated_at_mismatch" | "missing_base" | "entity_not_found";
  serverUpdatedAt?: string;
  clientBaseUpdatedAt?: string;
};

export function buildBaseSnapshot(updatedAt: string | null | undefined): BaseSnapshot {
  const baseUpdatedAt = updatedAt
    ? String(updatedAt).slice(0, 19)
    : null;
  const baseVersion = stableHash(`${baseUpdatedAt ?? "null"}|v1`);
  return { baseUpdatedAt, baseVersion };
}

export function buildBaseSnapshotFromPayload(
  payload: Record<string, unknown>,
): BaseSnapshot | null {
  const raw =
    payload.baseUpdatedAt ??
    payload.base_updated_at ??
    (payload.patch as Record<string, unknown> | undefined)?.baseUpdatedAt;
  const version = payload.baseVersion ?? payload.base_version;
  if (!raw && !version) return null;
  if (version && typeof version === "string") {
    return {
      baseUpdatedAt: raw ? String(raw).slice(0, 19) : null,
      baseVersion: version,
    };
  }
  return buildBaseSnapshot(raw as string);
}

/** Valida se a versão base ainda corresponde ao servidor. */
export async function validateBaseVersion(
  procedure: string,
  entityId: string,
  snapshot: BaseSnapshot,
): Promise<boolean> {
  const table = entityTableForProcedure(procedure);
  if (!table || !entityId) return true;

  const { data } = await supabase
    .from(table)
    .select("updated_at")
    .eq("id", entityId)
    .maybeSingle();

  if (!data?.updated_at) return !snapshot.baseUpdatedAt;

  const serverSnap = buildBaseSnapshot(data.updated_at);
  return serverSnap.baseVersion === snapshot.baseVersion;
}

export async function detectStaleMutation(
  procedure: string,
  payload: Record<string, unknown>,
): Promise<StaleMutationResult> {
  const updateProcedures = new Set([
    "animais.atualizar",
    "vendas.atualizar",
    "custos.atualizar",
    "lotes.atualizar",
  ]);
  if (!updateProcedures.has(procedure)) {
    return { stale: false };
  }

  const entityId = String(payload.id ?? "");
  const snapshot = buildBaseSnapshotFromPayload(payload);

  if (!entityId || !snapshot?.baseUpdatedAt) {
    return { stale: false, reason: "missing_base" };
  }

  const table = entityTableForProcedure(procedure);
  if (!table) return { stale: false };

  const { data, error } = await supabase
    .from(table)
    .select("updated_at")
    .eq("id", entityId)
    .maybeSingle();

  if (error || !data) {
    emitSyncEvent("stale_mutation_detected", { procedure, reason: "entity_not_found" });
    return { stale: true, reason: "entity_not_found" };
  }

  const serverUpdatedAt = String(data.updated_at);
  const mismatch = compareUpdatedAt(serverUpdatedAt, snapshot.baseUpdatedAt);

  if (mismatch) {
    emitSyncEvent("base_version_mismatch", { procedure, operationId: String(payload.operationId ?? "") });
    emitSyncEvent("stale_mutation_detected", { procedure, reason: "updated_at_mismatch" });
    return {
      stale: true,
      reason: "updated_at_mismatch",
      serverUpdatedAt,
      clientBaseUpdatedAt: snapshot.baseUpdatedAt,
    };
  }

  const valid = await validateBaseVersion(procedure, entityId, snapshot);
  if (!valid) {
    emitSyncEvent("overwrite_prevented", { procedure, operationId: String(payload.operationId ?? "") });
    return {
      stale: true,
      reason: "updated_at_mismatch",
      serverUpdatedAt,
      clientBaseUpdatedAt: snapshot.baseUpdatedAt,
    };
  }

  return { stale: false };
}

function entityTableForProcedure(procedure: string): string | null {
  if (procedure.startsWith("animais.")) return "animais";
  if (procedure.startsWith("vendas.")) return "vendas";
  if (procedure.startsWith("custos.")) return "custos";
  if (procedure.startsWith("lotes.")) return "lotes";
  return null;
}
