import { logger } from "@/lib/logger";

export type SyncEventName =
  | "sync_started"
  | "sync_completed"
  | "sync_failed"
  | "sync_conflict"
  | "queue_corruption_detected"
  | "recovery_applied"
  | "replay_blocked"
  | "duplicate_prevented"
  | "stale_mutation_detected"
  | "base_version_mismatch"
  | "overwrite_prevented"
  | "distributed_mapping_loaded"
  | "distributed_mapping_applied"
  | "duplicate_mapping_blocked"
  | "transaction_started"
  | "transaction_recovered"
  | "partial_commit_detected"
  | "rollback_applied"
  | "auto_merge_applied"
  | "manual_review_required"
  | "unsafe_overwrite_blocked"
  | "queue_compacted"
  | "replay_saved"
  | "redundant_mutation_removed"
  | "sync_state_changed"
  | "invalid_transition_detected"
  | "degraded_mode_entered"
  | "recovery_completed"
  | "invariant_failed"
  | "orphan_reference_detected"
  | "stuck_sync_detected"
  | "invalid_queue_state"
  | "transaction_inconsistency"
  | "dead_letter_created"
  | "operation_quarantined"
  | "dead_letter_restored"
  | "timeout_detected"
  | "recovery_retry_started"
  | "app_backgrounded"
  | "app_resumed"
  | "reconnect_after_resume"
  | "suspended_flush_recovered"
  | "peso_sync_started"
  | "peso_sync_completed"
  | "peso_replay_blocked"
  | "peso_orphan_prevented"
  | "peso_conflict_detected"
  | "peso_duplicate_blocked"
  | "peso_manual_review_required";

const ALLOWED_KEYS = new Set([
  "procedure",
  "operationId",
  "status",
  "retryCount",
  "enviadas",
  "falhas",
  "ignoradas",
  "conflitos",
  "travadas",
  "reason",
  "deviceId",
  "fazendaId",
  "durationMs",
  "queueSize",
]);

/** Remove campos que possam conter PII (brinco, comprador, etc.). */
export function sanitizeSyncContext(
  context: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(context)) {
    if (!ALLOWED_KEYS.has(k)) continue;
    if (typeof v === "string" && v.length > 120) {
      out[k] = `${v.slice(0, 40)}…`;
      continue;
    }
    out[k] = v;
  }
  return out;
}

export function emitSyncEvent(
  name: SyncEventName,
  context?: Record<string, unknown>,
): void {
  const safe = context ? sanitizeSyncContext(context) : undefined;
  logger.info(name, safe);
}
