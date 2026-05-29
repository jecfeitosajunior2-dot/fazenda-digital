import { getLifecycleListenerCount } from "@/lib/app-lifecycle";
import { getSyncState } from "@/lib/sync-state-machine";

export type RuntimeLeakReport = {
  lifecycleListeners: number;
  syncState: string;
  pendingTimers: number;
  notes: string[];
};

const timerRegistry = new Set<ReturnType<typeof setInterval>>();

/** Registra interval para auditoria DEV (opcional). */
export function trackInterval(id: ReturnType<typeof setInterval>): void {
  timerRegistry.add(id);
}

export function untrackInterval(id: ReturnType<typeof setInterval>): void {
  timerRegistry.delete(id);
}

export function inspectRuntimeLeaks(): RuntimeLeakReport {
  const notes: string[] = [];
  const lifecycleListeners = getLifecycleListenerCount();

  if (lifecycleListeners > 12) {
    notes.push(`muitos listeners de lifecycle: ${lifecycleListeners}`);
  }
  if (timerRegistry.size > 5) {
    notes.push(`intervals rastreados: ${timerRegistry.size}`);
  }

  return {
    lifecycleListeners,
    syncState: getSyncState().state,
    pendingTimers: timerRegistry.size,
    notes,
  };
}
