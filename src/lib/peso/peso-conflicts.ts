import { supabase } from "@/integrations/supabase/client";
import { emitSyncEvent } from "@/lib/sync-observability";
import { buildPesoCausalKey } from "@/lib/peso/peso-operation-model";
import { recordPesoMetric } from "@/lib/peso/peso-metrics";

export type PesoConflictResult =
  | { action: "allow" }
  | { action: "duplicate_blocked" }
  | { action: "manual_review"; message: string };

const MAX_WEIGHT_KG = 1500;
const MIN_WEIGHT_KG = 10;

/** Política de conflito para pesagens — sem LWW. */
export async function evaluatePesoConflict(
  payload: Record<string, unknown>,
): Promise<PesoConflictResult> {
  const fazendaId = String(payload.fazenda_id ?? "");
  const animalId = String(payload.animal_id ?? "");
  const data = String(payload.data ?? new Date().toISOString().slice(0, 10));
  const peso = Number(payload.peso);

  if (!fazendaId || !animalId || !Number.isFinite(peso)) {
    emitSyncEvent("peso_manual_review_required", { reason: "invalid_payload" });
    return { action: "manual_review", message: "Dados da pesagem incompletos." };
  }

  if (peso < MIN_WEIGHT_KG || peso > MAX_WEIGHT_KG) {
    emitSyncEvent("peso_conflict_detected", { reason: "impossible_weight" });
    void recordPesoMetric("pesoConflictRate", 1);
    return {
      action: "manual_review",
      message: "Peso fora do intervalo operacional — precisa de revisão.",
    };
  }

  const { data: existentes } = await supabase
    .from("pesagens")
    .select("id, peso, data, created_at")
    .eq("fazenda_id", fazendaId)
    .eq("animal_id", animalId)
    .eq("data", data);

  const exact = (existentes ?? []).find((r) => Number(r.peso) === peso);
  if (exact?.id) {
    emitSyncEvent("peso_duplicate_blocked", { reason: "server_exact_match" });
    void recordPesoMetric("pesoReplayBlocked", 1);
    return { action: "duplicate_blocked" };
  }

  const sameDay = (existentes ?? []).filter((r) => r.data === data);
  if (sameDay.length > 0) {
    const divergente = sameDay.some((r) => Math.abs(Number(r.peso) - peso) > 0.01);
    if (divergente) {
      emitSyncEvent("peso_conflict_detected", { reason: "same_day_weight_divergence" });
      void recordPesoMetric("pesoConflictRate", 1);
      emitSyncEvent("peso_manual_review_required", { reason: "weight_divergence" });
      return {
        action: "manual_review",
        message: "Já existe pesagem nesta data com valor diferente — precisa de revisão.",
      };
    }
  }

  const key = buildPesoCausalKey({ animalId, data, peso, enqueuedAt: 0 });
  if (payload._causalKey && payload._causalKey !== key) {
    emitSyncEvent("peso_replay_blocked", { reason: "causal_key_mismatch" });
    return { action: "duplicate_blocked" };
  }

  return { action: "allow" };
}

/** Append-safe: nunca sobrescreve pesagem existente. */
export function appendSafePesoMerge(
  serverRows: Array<{ data: string; peso: number }>,
  incoming: { data: string; peso: number },
): boolean {
  return !serverRows.some((r) => r.data === incoming.data && Number(r.peso) === incoming.peso);
}
