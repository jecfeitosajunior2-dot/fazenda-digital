import { emitSyncEvent } from "@/lib/sync-observability";
import { runAllInvariants } from "@/lib/sync-invariants";
import { scanAndQuarantineDeadLetters } from "@/lib/dead-letter-queue";
import { checkSyncTimeouts, startSyncTimeoutWatcher } from "@/lib/sync-timeouts";
import { refreshSyncStateFromQueue, transitionSyncState } from "@/lib/sync-state-machine";
import { recoverIncompleteTransactions } from "@/lib/sync-transaction";
import { processReconciliationQueue } from "@/lib/reconciliation-engine";
import { scheduleFlush } from "@/lib/sync";

type ListenerEntry = { target: EventTarget; type: string; handler: EventListener };

const registry: ListenerEntry[] = [];
let installed = false;
let resumeDebounce: ReturnType<typeof setTimeout> | null = null;

function track(target: EventTarget, type: string, handler: EventListener): void {
  target.addEventListener(type, handler);
  registry.push({ target, type, handler });
}

export function getLifecycleListenerCount(): number {
  return registry.length;
}

async function onResume(reason: string): Promise<void> {
  emitSyncEvent("app_resumed", { reason });
  emitSyncEvent("reconnect_after_resume", { reason });

  await recoverIncompleteTransactions();
  await processReconciliationQueue();
  await scanAndQuarantineDeadLetters();
  await runAllInvariants("boot").catch(() => undefined);
  await checkSyncTimeouts();
  await refreshSyncStateFromQueue("app_resume");
  scheduleFlush();
}

function scheduleResume(reason: string): void {
  if (resumeDebounce) clearTimeout(resumeDebounce);
  resumeDebounce = setTimeout(() => {
    resumeDebounce = null;
    void onResume(reason);
  }, 400);
}

/** Instala handlers de lifecycle (idempotente). */
export function installAppLifecycle(): void {
  if (typeof window === "undefined" || installed) return;
  installed = true;

  track(window, "online", () => {
    void transitionSyncState("PENDING", "reconnect").then(() => scheduleFlush());
  });

  track(window, "offline", () => {
    void transitionSyncState("OFFLINE", "navigator_offline");
  });

  track(document, "visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      emitSyncEvent("app_backgrounded", { reason: "visibility_hidden" });
      return;
    }
    if (navigator.onLine) {
      scheduleResume("visibility_visible");
    }
  });

  if ("onfreeze" in document) {
    track(document, "freeze", () => {
      emitSyncEvent("app_backgrounded", { reason: "page_freeze" });
    });
  }
  if ("onresume" in document) {
    track(document, "resume", () => {
      scheduleResume("page_resume");
    });
  }

  startSyncTimeoutWatcher();

  void onResume("boot");
}

export function teardownAppLifecycle(): void {
  for (const { target, type, handler } of registry) {
    target.removeEventListener(type, handler);
  }
  registry.length = 0;
  installed = false;
  if (resumeDebounce) clearTimeout(resumeDebounce);
}
