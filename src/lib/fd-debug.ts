import { db, listPendingMutations, listSyncHistory } from "@/lib/offline-db";
import { exportMappings } from "@/lib/local-entity-mappings";
import { readFazendaSnapshotCache } from "@/lib/offline-cache";
import { runStorageHealthCheck } from "@/lib/storage-health";
import { flushPending, scheduleFlush, isSyncRunning } from "@/lib/sync";
import { getSyncConfidence } from "@/lib/sync-confidence";
import { processReconciliationQueue } from "@/lib/reconciliation-engine";
import { registerLocalMapping } from "@/lib/local-entity-mappings";
import {
  exportSyncStateHistory,
  getSyncState,
  transitionSyncState,
} from "@/lib/sync-state-machine";
import { runAllInvariants } from "@/lib/sync-invariants";
import { listDeadLetters, inspectDeadLetter, restoreDeadLetter } from "@/lib/dead-letter-queue";
import { getSyncMetrics, getSyncHealthScore } from "@/lib/sync-metrics";
import { visualizeQueue } from "@/lib/queue-visualizer";
import { inspectRuntimeLeaks } from "@/lib/runtime-leak-inspector";
import { simulateCampoSession, auditPesoQueuePressure } from "@/lib/peso/peso-campo-simulator";
import { getPesoOperationalHealth } from "@/lib/peso/peso-metrics";

export type FdDebugApi = {
  exportQueue: () => Promise<unknown>;
  exportSyncHistory: () => Promise<unknown>;
  exportMappings: () => Promise<unknown>;
  exportOfflineState: (fazendaId?: string) => Promise<unknown>;
  healthCheck: () => Promise<unknown>;
  clearCorruptedEntries: () => Promise<unknown>;
  simulateReconnect: () => Promise<unknown>;
  simulateConflict: (localId: string, serverId: string, fazendaId: string) => Promise<unknown>;
  isSyncRunning: () => boolean;
  getSyncConfidence: () => Promise<unknown>;
  getSyncState: () => unknown;
  exportSyncStateHistory: () => Promise<unknown>;
  transitionSyncState: (to: string, reason: string) => Promise<unknown>;
  runInvariants: (context?: string) => Promise<unknown>;
  getSyncMetrics: () => Promise<unknown>;
  getSyncHealthScore: () => Promise<number>;
  visualizeQueue: () => Promise<unknown>;
  exportSyncStateHistoryFull: () => Promise<unknown>;
  listDeadLetters: () => Promise<unknown>;
  inspectDeadLetter: (id: number) => Promise<unknown>;
  restoreDeadLetter: (id: number) => Promise<unknown>;
  inspectRuntimeLeaks: () => unknown;
  getPesoOperationalHealth: () => Promise<unknown>;
  simulateCampoSession: (opts?: unknown) => Promise<unknown>;
  auditPesoQueuePressure: (n?: number) => Promise<unknown>;
};

export function installFdDebug(): void {
  if (typeof window === "undefined") return;
  if (!import.meta.env.DEV) return;

  const api: FdDebugApi = {
    exportQueue: async () => listPendingMutations(),
    exportSyncHistory: async () => listSyncHistory(200),
    exportMappings: async () => exportMappings(),
    exportOfflineState: async (fazendaId?: string) => ({
      queue: await listPendingMutations(),
      mappings: await exportMappings(),
      snapshot: fazendaId ? await readFazendaSnapshotCache(fazendaId) : null,
      confidence: await getSyncConfidence(),
      syncRunning: isSyncRunning(),
      syncState: getSyncState(),
      metrics: await getSyncMetrics(),
    }),
    healthCheck: async () => runStorageHealthCheck(),
    clearCorruptedEntries: async () => {
      const report = await runStorageHealthCheck();
      await processReconciliationQueue();
      return report;
    },
    simulateReconnect: async () => {
      scheduleFlush();
      return flushPending();
    },
    simulateConflict: async (localId, serverId, fazendaId) => {
      await registerLocalMapping(localId, serverId, "animal", fazendaId);
      return { localId, serverId, fazendaId };
    },
    isSyncRunning,
    getSyncConfidence,
    getSyncState,
    exportSyncStateHistory,
    exportSyncStateHistoryFull: exportSyncStateHistory,
    transitionSyncState: async (to, reason) =>
      transitionSyncState(to as Parameters<typeof transitionSyncState>[0], reason),
    runInvariants: async (context = "dev") =>
      runAllInvariants(context as Parameters<typeof runAllInvariants>[0]),
    getSyncMetrics,
    getSyncHealthScore,
    visualizeQueue,
    listDeadLetters,
    inspectDeadLetter,
    restoreDeadLetter: async (id) => restoreDeadLetter(id),
    inspectRuntimeLeaks,
    getPesoOperationalHealth,
    simulateCampoSession,
    auditPesoQueuePressure,
  };

  (window as unknown as { __FD_DEBUG?: FdDebugApi }).__FD_DEBUG = api;
  console.info("[farm-app] __FD_DEBUG disponível (somente DEV)");
}
