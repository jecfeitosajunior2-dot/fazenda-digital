import { supabase } from "@/integrations/supabase/client";
import { emitSyncEvent } from "@/lib/sync-observability";
import { compareUpdatedAt } from "@/lib/sync-types";

export type ConflictInfo = {
  entity: string;
  entityId: string;
  serverUpdatedAt: string;
  clientBaseUpdatedAt: string;
  message: string;
};

function normalizeTs(v: unknown): string | null {
  if (v == null || v === "") return null;
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 19) : s;
}

const CONFLICT_PROCEDURES = new Set([
  "animais.atualizar",
  "vendas.atualizar",
  "custos.atualizar",
  "lotes.atualizar",
]);

/**
 * Detecta conflito de versão antes de aplicar mutação no servidor.
 * Não sobrescreve silenciosamente — retorna ConflictInfo ou null.
 */
export async function detectSyncConflict(
  procedure: string,
  payload: Record<string, unknown>,
): Promise<ConflictInfo | null> {
  if (!CONFLICT_PROCEDURES.has(procedure)) return null;

  const baseUpdatedAt = normalizeTs(
    payload.baseUpdatedAt ??
      payload.base_updated_at ??
      (payload.patch as Record<string, unknown> | undefined)?.baseUpdatedAt,
  );

  if (procedure === "animais.atualizar") {
    const id = String(payload.id ?? "");
    if (!id || !baseUpdatedAt) return null;
    const { data, error } = await supabase
      .from("animais")
      .select("updated_at")
      .eq("id", id)
      .maybeSingle();
    if (error || !data?.updated_at) return null;
    if (compareUpdatedAt(data.updated_at, baseUpdatedAt)) {
      emitSyncEvent("sync_conflict", {
        procedure,
        operationId: String(payload.operationId ?? ""),
        fazendaId: String((payload.fazenda_id as string) ?? ""),
        reason: "updated_at_mismatch",
      });
      return {
        entity: "animal",
        entityId: id,
        serverUpdatedAt: String(data.updated_at),
        clientBaseUpdatedAt: baseUpdatedAt,
        message: "Este animal foi alterado em outro dispositivo.",
      };
    }
    return null;
  }

  if (procedure === "vendas.atualizar") {
    const id = String(payload.id ?? "");
    if (!id || !baseUpdatedAt) return null;
    const { data } = await supabase.from("vendas").select("updated_at").eq("id", id).maybeSingle();
    if (data?.updated_at && compareUpdatedAt(data.updated_at, baseUpdatedAt)) {
      emitSyncEvent("sync_conflict", { procedure, reason: "updated_at_mismatch" });
      return {
        entity: "venda",
        entityId: id,
        serverUpdatedAt: String(data.updated_at),
        clientBaseUpdatedAt: baseUpdatedAt,
        message: "Esta venda foi alterada em outro dispositivo.",
      };
    }
  }

  if (procedure === "custos.atualizar") {
    const id = String(payload.id ?? "");
    if (!id || !baseUpdatedAt) return null;
    const { data } = await supabase.from("custos").select("updated_at").eq("id", id).maybeSingle();
    if (data?.updated_at && compareUpdatedAt(data.updated_at, baseUpdatedAt)) {
      emitSyncEvent("sync_conflict", { procedure, reason: "updated_at_mismatch" });
      return {
        entity: "custo",
        entityId: id,
        serverUpdatedAt: String(data.updated_at),
        clientBaseUpdatedAt: baseUpdatedAt,
        message: "Este custo foi alterado em outro dispositivo.",
      };
    }
  }

  return null;
}
