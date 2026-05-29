/**
 * Resultado de uma operação de persistência (servidor ou fila offline).
 */

export type PersistOutcome =
  | { status: "persisted" }
  | { status: "queued" }
  | { status: "failed"; message: string }
  | { status: "skipped"; reason: string };

export const PERSIST_SKIPPED_LOCK: PersistOutcome = {
  status: "skipped",
  reason: "Operação em andamento",
};
