/**
 * Modelo operacional explícito do domínio PESO (pesagens).
 * Eventos críticos: sem compactação, sem reorder, sem merge destrutivo.
 */

export type PesoOperationalState =
  | "PENDING_LOCAL"
  | "WAITING_ANIMAL_RECONCILIATION"
  | "SYNCING"
  | "SYNCED"
  | "CONFLICT"
  | "DEAD_LETTER"
  | "QUARANTINED";

export type PesoCausalMeta = {
  animalId: string;
  brinco?: string;
  data: string;
  peso: number;
  operationId?: string;
  enqueuedAt: number;
};

export const PESO_PROCEDURES = new Set(["pesagens.criar", "pesagens.insert", "voz.pesagem"]);

/** Pesagens nunca entram em compactação da fila. */
export const PESO_COMPACTION_ALLOWED = false;

/** Sem last-write-wins em peso — apenas append-safe / dedupe / revisão manual. */
export const PESO_LWW_ALLOWED = false;

export const PESO_MAX_RETRIES = 5;

export const PESO_DEAD_LETTER_REASONS = new Set([
  "retry_exhausted",
  "orphan_irreparable",
  "persistent_conflict",
  "corrupt_payload",
  "impossible_weight_divergence",
]);

export function isPesoProcedure(procedure: string): boolean {
  return PESO_PROCEDURES.has(procedure);
}

export function derivePesoOperationalState(input: {
  syncStatus?: string;
  ultimoErro?: string;
  tentativas?: number;
  animalId: string;
  hasMapping: boolean;
  isDeadLetter?: boolean;
  isQuarantined?: boolean;
}): PesoOperationalState {
  if (input.isQuarantined) return "QUARANTINED";
  if (input.isDeadLetter) return "DEAD_LETTER";
  if (input.ultimoErro?.includes("precisa de revisão") || input.syncStatus === "conflict") {
    return "CONFLICT";
  }
  if (input.syncStatus === "syncing") return "SYNCING";
  if (input.syncStatus === "synced") return "SYNCED";
  if (!input.hasMapping && input.animalId.startsWith("local-")) {
    return "WAITING_ANIMAL_RECONCILIATION";
  }
  return "PENDING_LOCAL";
}

export function buildPesoCausalKey(meta: Pick<PesoCausalMeta, "animalId" | "data" | "peso">): string {
  return `${meta.animalId}|${meta.data}|${meta.peso}`;
}
