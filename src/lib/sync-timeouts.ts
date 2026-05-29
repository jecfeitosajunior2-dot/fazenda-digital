import { emitSyncEvent } from "@/lib/sync-observability";
import { recoverIncompleteTransactions } from "@/lib/sync-transaction";
import { trackInterval } from "@/lib/runtime-leak-inspector";
import {
  getSyncState,
  refreshSyncStateFromQueue,
  transitionSyncState,
} from "@/lib/sync-state-machine";

export const FLUSHING_TIMEOUT_MS = 120_000;
export const RECOVERING_TIMEOUT_MS = 60_000;
export const RECONCILING_TIMEOUT_MS = 90_000;

type TimeoutKind = "FLUSHING" | "RECOVERING" | "RECONCILING";

const TIMEOUTS: Record<TimeoutKind, number> = {
  FLUSHING: FLUSHING_TIMEOUT_MS,
  RECOVERING: RECOVERING_TIMEOUT_MS,
  RECONCILING: RECONCILING_TIMEOUT_MS,
};

/** Detecta estados presos e força recovery seguro (sem apagar fila). */
export async function checkSyncTimeouts(): Promise<boolean> {
  const snap = getSyncState();
  const kind = snap.state as TimeoutKind;
  const limit = TIMEOUTS[kind];
  if (!limit) return false;

  const elapsed = Date.now() - snap.since;
  if (elapsed < limit) return false;

  emitSyncEvent("timeout_detected", {
    reason: kind,
    durationMs: elapsed,
  });

  if (kind === "FLUSHING" || kind === "RECOVERING") {
    await recoverIncompleteTransactions();
  }

  await transitionSyncState("DEGRADED", `timeout:${kind.toLowerCase()}`);
  emitSyncEvent("degraded_mode_entered", { reason: `timeout_${kind.toLowerCase()}` });
  emitSyncEvent("recovery_retry_started", { reason: kind });

  await refreshSyncStateFromQueue("timeout_recovery");
  return true;
}

let timeoutInterval: ReturnType<typeof setInterval> | null = null;

export function startSyncTimeoutWatcher(): void {
  if (typeof window === "undefined" || timeoutInterval) return;
  timeoutInterval = setInterval(() => {
    void checkSyncTimeouts();
  }, 15_000);
  trackInterval(timeoutInterval);
}

export function stopSyncTimeoutWatcher(): void {
  if (timeoutInterval) {
    clearInterval(timeoutInterval);
    timeoutInterval = null;
  }
}
