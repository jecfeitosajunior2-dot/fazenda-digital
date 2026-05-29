import { getPendingIntegritySummary, getSyncMeta, setSyncMeta } from "@/lib/offline-db";
import { emitSyncEvent } from "@/lib/sync-observability";

export type SyncState =
  | "IDLE"
  | "OFFLINE"
  | "PENDING"
  | "FLUSHING"
  | "RECONCILING"
  | "RECOVERING"
  | "CONFLICT"
  | "DEGRADED"
  | "HEALTHY";

export type SyncStateSnapshot = {
  state: SyncState;
  since: number;
  reason: string;
  blocksFlush: boolean;
  blocksHealthy: boolean;
};

export type SyncStateHistoryEntry = {
  from: SyncState;
  to: SyncState;
  at: number;
  reason: string;
};

const HISTORY_KEY = "syncStateHistory";
const CURRENT_KEY = "syncStateCurrent";
const MAX_HISTORY = 40;

/** Transições permitidas (grafo dirigido). */
const VALID_TRANSITIONS: Record<SyncState, readonly SyncState[]> = {
  IDLE: ["OFFLINE", "PENDING", "FLUSHING", "RECONCILING", "RECOVERING", "CONFLICT", "DEGRADED", "HEALTHY"],
  OFFLINE: ["IDLE", "PENDING", "RECOVERING"],
  PENDING: ["FLUSHING", "OFFLINE", "CONFLICT", "DEGRADED", "IDLE", "RECONCILING", "RECOVERING", "HEALTHY"],
  FLUSHING: ["PENDING", "RECONCILING", "CONFLICT", "DEGRADED", "HEALTHY", "IDLE", "RECOVERING"],
  RECONCILING: ["PENDING", "FLUSHING", "IDLE", "HEALTHY", "RECOVERING", "CONFLICT", "DEGRADED"],
  RECOVERING: ["PENDING", "IDLE", "FLUSHING", "DEGRADED", "HEALTHY", "RECONCILING", "CONFLICT"],
  CONFLICT: ["PENDING", "FLUSHING", "OFFLINE", "IDLE", "DEGRADED", "HEALTHY", "RECONCILING", "RECOVERING"],
  DEGRADED: ["PENDING", "RECOVERING", "CONFLICT", "OFFLINE", "IDLE", "FLUSHING", "RECONCILING", "HEALTHY"],
  HEALTHY: ["PENDING", "OFFLINE", "FLUSHING", "CONFLICT", "IDLE", "RECONCILING", "DEGRADED", "RECOVERING"],
};

let current: SyncStateSnapshot = {
  state: "IDLE",
  since: Date.now(),
  reason: "init",
  blocksFlush: false,
  blocksHealthy: false,
};

let hydrated = false;
let transitionLock: Promise<void> = Promise.resolve();
let flushActive = false;

export function setFlushActive(active: boolean): void {
  flushActive = active;
}

export function isFlushActive(): boolean {
  return flushActive;
}

async function withTransitionLock<T>(fn: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = transitionLock;
  transitionLock = prev.then(() => gate);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function computeFlags(state: SyncState): Pick<SyncStateSnapshot, "blocksFlush" | "blocksHealthy"> {
  return {
    blocksFlush: state === "FLUSHING" || state === "RECOVERING" || state === "RECONCILING",
    blocksHealthy: state !== "HEALTHY",
  };
}

export function assertValidTransition(from: SyncState, to: SyncState): boolean {
  if (from === to) return true;
  return VALID_TRANSITIONS[from].includes(to);
}

/** Estado operacional atual (síncrono, em memória). */
export function getSyncState(): SyncStateSnapshot {
  return { ...current };
}

export function canStartFlush(): boolean {
  return !current.blocksFlush;
}

/** CONFLICT não bloqueia leitura offline — apenas envio/flush. */
export function isOfflineReadAllowed(): boolean {
  return true;
}

async function persistHistory(entry: SyncStateHistoryEntry): Promise<void> {
  const prev = (await getSyncMeta<SyncStateHistoryEntry[]>(HISTORY_KEY)) ?? [];
  const next = [...prev, entry].slice(-MAX_HISTORY);
  await setSyncMeta(HISTORY_KEY, next);
  await setSyncMeta(CURRENT_KEY, {
    state: entry.to,
    since: entry.at,
    reason: entry.reason,
  });
}

async function hydrateFromMeta(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  const saved = await getSyncMeta<{ state: SyncState; since: number; reason: string }>(CURRENT_KEY);
  if (saved?.state && VALID_TRANSITIONS[saved.state]) {
    const flags = computeFlags(saved.state);
    current = {
      state: saved.state,
      since: saved.since ?? Date.now(),
      reason: saved.reason ?? "hydrated",
      ...flags,
    };
  }
}

async function guardTransition(from: SyncState, to: SyncState, reason: string): Promise<boolean> {
  if (to === "FLUSHING" && from === "RECOVERING") {
    emitSyncEvent("invalid_transition_detected", { reason: "flush_blocked_during_recovering" });
    return false;
  }
  if (to === "FLUSHING" && from === "RECONCILING" && !reason.includes("resume")) {
    emitSyncEvent("invalid_transition_detected", { reason: "flush_blocked_during_reconciling" });
    return false;
  }
  if (to === "HEALTHY") {
    const summary = await getPendingIntegritySummary();
    if (summary.pending > 0) {
      emitSyncEvent("invalid_transition_detected", { reason: "healthy_with_pending" });
      return false;
    }
    if (summary.conflict > 0) {
      emitSyncEvent("invalid_transition_detected", { reason: "healthy_with_conflict" });
      return false;
    }
  }
  if (to === "DEGRADED" && from !== "DEGRADED") {
    emitSyncEvent("degraded_mode_entered", { reason });
  }
  return true;
}

/**
 * Transição explícita com guards. Idempotente se `to` === estado atual.
 */
export async function transitionSyncState(
  to: SyncState,
  reason: string,
): Promise<boolean> {
  return withTransitionLock(async () => {
    await hydrateFromMeta();
    const from = current.state;

    if (from === to) {
      if (to === "FLUSHING") {
        emitSyncEvent("invalid_transition_detected", { reason: "parallel_flush" });
        return false;
      }
      current = { ...current, reason, since: current.since };
      return true;
    }

    if (!assertValidTransition(from, to)) {
      emitSyncEvent("invalid_transition_detected", {
        reason: `${from}->${to}:${reason}`,
      });
      return false;
    }

    if (!(await guardTransition(from, to, reason))) {
      return false;
    }

    const at = Date.now();
    const flags = computeFlags(to);
    current = { state: to, since: at, reason, ...flags };

    const entry: SyncStateHistoryEntry = { from, to, at, reason };
    await persistHistory(entry);

    emitSyncEvent("sync_state_changed", {
      reason: `${from}->${to}:${reason}`,
      status: to,
    });

    if (from === "RECOVERING" && to !== "RECOVERING") {
      emitSyncEvent("recovery_completed", { reason });
    }

    return true;
  });
}

/** Deriva estado alvo a partir da fila e conectividade. */
export async function refreshSyncStateFromQueue(reason: string): Promise<SyncState> {
  await hydrateFromMeta();

  const online = typeof navigator === "undefined" || navigator.onLine;
  if (!online) {
    await transitionSyncState("OFFLINE", reason);
    return "OFFLINE";
  }

  const summary = await getPendingIntegritySummary();
  let target: SyncState;

  if (summary.conflict > 0) {
    target = "CONFLICT";
  } else if (summary.failed > 0 || summary.travadas > 0) {
    target = "DEGRADED";
  } else if (summary.pending > 0) {
    target = "PENDING";
  } else if (summary.total === 0) {
    target = "HEALTHY";
  } else {
    target = "PENDING";
  }

  const ok = await transitionSyncState(target, reason);
  if (!ok && target === "HEALTHY") {
    await transitionSyncState("PENDING", `${reason}:healthy_fallback`);
    return "PENDING";
  }

  return getSyncState().state;
}

export async function getSyncStateHistory(): Promise<SyncStateHistoryEntry[]> {
  await hydrateFromMeta();
  return (await getSyncMeta<SyncStateHistoryEntry[]>(HISTORY_KEY)) ?? [];
}

export async function exportSyncStateHistory(): Promise<{
  current: SyncStateSnapshot;
  history: SyncStateHistoryEntry[];
}> {
  return {
    current: getSyncState(),
    history: await getSyncStateHistory(),
  };
}

/** Marca início de sub-fase RECONCILING durante flush ativo. */
export async function enterReconcilingPhase(reason: string): Promise<boolean> {
  const from = getSyncState().state;
  if (from === "FLUSHING") {
    return transitionSyncState("RECONCILING", reason);
  }
  if (from === "RECONCILING") return true;
  return transitionSyncState("RECONCILING", reason);
}

/** Retoma FLUSHING após reconciliação interna. */
export async function leaveReconcilingPhase(reason: string): Promise<boolean> {
  const from = getSyncState().state;
  if (from === "RECONCILING") {
    return transitionSyncState("FLUSHING", reason);
  }
  return true;
}
