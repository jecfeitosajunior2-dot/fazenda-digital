import { supabase } from "@/integrations/supabase/client";
import { emitSyncEvent } from "@/lib/sync-observability";
import type { ConflictInfo } from "@/lib/sync-conflict";
import { getSyncMeta, setSyncMeta } from "@/lib/offline-db";

export type MergeScore = "SAFE_AUTO_MERGE" | "PARTIAL_MERGE" | "MANUAL_REQUIRED";

export type AutoResolveResult = {
  score: MergeScore;
  resolved: boolean;
  mergedPatch?: Record<string, unknown>;
  message?: string;
};

const SAFE_ANIMAL_FIELDS = new Set([
  "observacao",
  "lote_id",
  "dados_extra",
  "data_nascimento",
]);

const LWW_SAFE_FIELDS = new Set(["status"]);

const DESTRUCTIVE_FIELDS = new Set(["brinco", "fazenda_id"]);

const AUTO_MERGE_META = "autoMergeCount";

export async function incrementAutoMergeCount(): Promise<number> {
  const prev = (await getSyncMeta<number>(AUTO_MERGE_META)) ?? 0;
  const next = prev + 1;
  await setSyncMeta(AUTO_MERGE_META, next);
  return next;
}

export async function getAutoMergeCount(): Promise<number> {
  return (await getSyncMeta<number>(AUTO_MERGE_META)) ?? 0;
}

function scoreAnimalPatch(patch: Record<string, unknown>): MergeScore {
  const keys = Object.keys(patch).filter((k) => k !== "baseUpdatedAt" && k !== "baseVersion");
  if (keys.some((k) => DESTRUCTIVE_FIELDS.has(k))) {
    emitSyncEvent("unsafe_overwrite_blocked", { reason: "destructive_field" });
    return "MANUAL_REQUIRED";
  }
  const unsafe = keys.filter((k) => !SAFE_ANIMAL_FIELDS.has(k) && !LWW_SAFE_FIELDS.has(k));
  if (unsafe.length === 0) return "SAFE_AUTO_MERGE";
  const safeOnly = keys.filter((k) => SAFE_ANIMAL_FIELDS.has(k));
  if (safeOnly.length > 0 && unsafe.length > 0) return "PARTIAL_MERGE";
  return "MANUAL_REQUIRED";
}

/**
 * Tenta resolver conflito automaticamente quando seguro.
 * Conflitos inseguros → manual_review_required (status conflict na fila).
 */
export async function attemptAutoResolveConflict(
  conflict: ConflictInfo,
  procedure: string,
  payload: Record<string, unknown>,
): Promise<AutoResolveResult> {
  if (procedure !== "animais.atualizar") {
    emitSyncEvent("manual_review_required", { procedure, reason: "unsupported_entity" });
    return { score: "MANUAL_REQUIRED", resolved: false };
  }

  const id = String(payload.id ?? conflict.entityId);
  const patch = (payload.patch ?? {}) as Record<string, unknown>;
  const score = scoreAnimalPatch(patch);

  if (score === "MANUAL_REQUIRED") {
    emitSyncEvent("manual_review_required", { procedure, reason: "unsafe_fields" });
    return { score, resolved: false };
  }

  const { data: server } = await supabase.from("animais").select("*").eq("id", id).maybeSingle();
  if (!server) {
    return { score: "MANUAL_REQUIRED", resolved: false };
  }

  const merged: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (key === "baseUpdatedAt" || key === "baseVersion") continue;
    if (score === "PARTIAL_MERGE" && !SAFE_ANIMAL_FIELDS.has(key)) continue;
    if (SAFE_ANIMAL_FIELDS.has(key) || LWW_SAFE_FIELDS.has(key)) {
      merged[key] = value;
    }
  }

  if (merged.dados_extra && typeof merged.dados_extra === "object") {
    merged.dados_extra = {
      ...(server.dados_extra as Record<string, unknown> | null),
      ...(merged.dados_extra as Record<string, unknown>),
    };
  }

  if (Object.keys(merged).length === 0) {
    emitSyncEvent("manual_review_required", { procedure, reason: "empty_merge" });
    return { score, resolved: false };
  }

  const { error } = await supabase.from("animais").update(merged).eq("id", id);
  if (error) {
    return { score, resolved: false };
  }

  await incrementAutoMergeCount();
  emitSyncEvent("auto_merge_applied", { procedure, operationId: String(payload.operationId ?? "") });

  return {
    score,
    resolved: true,
    mergedPatch: merged,
    message: "Atualização conciliada automaticamente",
  };
}

/** Mescla campos não conflitantes (utilitário para testes). */
export function mergeNonConflictingFields(
  server: Record<string, unknown>,
  clientPatch: Record<string, unknown>,
  safeFields: Set<string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(clientPatch)) {
    if (!safeFields.has(key)) continue;
    if (server[key] === clientPatch[key]) continue;
    out[key] = clientPatch[key];
  }
  return out;
}
