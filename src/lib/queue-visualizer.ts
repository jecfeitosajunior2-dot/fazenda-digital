import { listDeadLetters } from "@/lib/dead-letter-queue";
import { listPendingMutations, listSyncHistory } from "@/lib/offline-db";
import { getActiveTransaction } from "@/lib/sync-transaction";
import { getSyncState, getSyncStateHistory } from "@/lib/sync-state-machine";
import { deriveQueueStatus } from "@/lib/sync-types";

export type QueueVisualizerRow = {
  operationId: string;
  procedure: string;
  entity: string;
  causalOrder: number;
  retries: number;
  status: string;
  transactionPhase: string | null;
  compacted: boolean;
  replayBlocked: boolean;
  deadLetter: boolean;
  reconciliationStatus: string;
};

export async function buildQueueVisualization(): Promise<{
  rows: QueueVisualizerRow[];
  state: ReturnType<typeof getSyncState>;
  history: Awaited<ReturnType<typeof getSyncStateHistory>>;
}> {
  const [pending, deadLetters, history, syncHistory, tx] = await Promise.all([
    listPendingMutations(),
    listDeadLetters(),
    getSyncStateHistory(),
    listSyncHistory(100),
    getActiveTransaction(),
  ]);

  const replayBlockedOps = new Set(
    syncHistory.filter((h) => h.error?.includes("deduped")).map((h) => h.operationId),
  );

  const deadOpIds = new Set(deadLetters.map((d) => d.operationId));

  const rows: QueueVisualizerRow[] = pending.map((item) => {
    const p = item.payload as Record<string, unknown> | undefined;
    const entity = String(p?.id ?? p?.animal_id ?? p?.brinco ?? "—");
    return {
      operationId: item.operationId,
      procedure: item.procedure,
      entity,
      causalOrder: item.criadoEm,
      retries: item.tentativas ?? 0,
      status: deriveQueueStatus(item),
      transactionPhase: tx?.phase ?? null,
      compacted: false,
      replayBlocked: replayBlockedOps.has(item.operationId),
      deadLetter: false,
      reconciliationStatus: String(item.ultimoErro ?? "").includes("Aguardando")
        ? "awaiting_reconcile"
        : "ready",
    };
  });

  for (const dl of deadLetters) {
    rows.push({
      operationId: dl.operationId,
      procedure: dl.procedure,
      entity: dl.procedure,
      causalOrder: dl.metadata.causalOrder,
      retries: dl.metadata.tentativas,
      status: dl.status,
      transactionPhase: null,
      compacted: false,
      replayBlocked: false,
      deadLetter: true,
      reconciliationStatus: dl.reason,
    });
  }

  rows.sort((a, b) => a.causalOrder - b.causalOrder);

  return { rows, state: getSyncState(), history };
}

/** Imprime tabela no console (DEV). */
export async function visualizeQueue(): Promise<QueueVisualizerRow[]> {
  const { rows, state, history } = await buildQueueVisualization();
  console.table(
    rows.map((r) => ({
      operationId: r.operationId.slice(0, 24),
      procedure: r.procedure,
      entity: r.entity,
      status: r.status,
      retries: r.retries,
      tx: r.transactionPhase ?? "—",
      dl: r.deadLetter ? "yes" : "",
      reconcile: r.reconciliationStatus,
    })),
  );
  console.info("[farm-app] sync state", state.state, state.reason);
  console.info("[farm-app] state history entries", history.length);
  return rows;
}
