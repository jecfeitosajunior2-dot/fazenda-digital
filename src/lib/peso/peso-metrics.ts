import { getSyncMeta, setSyncMeta, listPendingMutations } from "@/lib/offline-db";
import { countDeadLetters } from "@/lib/dead-letter-queue";
import { getSyncMetrics, getSyncHealthScore } from "@/lib/sync-metrics";
import { isPesoProcedure } from "@/lib/peso/peso-operation-model";
import { listPesoPendingMutations } from "@/lib/peso/peso-queue";

const PESO_METRICS_KEY = "pesoMetricsCounters";

type PesoCounters = Record<string, { sum: number; count: number }>;

export async function recordPesoMetric(name: string, value: number): Promise<void> {
  const counters = (await getSyncMeta<PesoCounters>(PESO_METRICS_KEY)) ?? {};
  const prev = counters[name] ?? { sum: 0, count: 0 };
  counters[name] = { sum: prev.sum + value, count: prev.count + 1 };
  await setSyncMeta(PESO_METRICS_KEY, counters);
}

function avg(counters: PesoCounters, key: string): number {
  const c = counters[key];
  if (!c?.count) return 0;
  return Math.round(c.sum / c.count);
}

export type PesoOperationalMetrics = {
  pesoQueueSize: number;
  pesoConvergenceTime: number;
  pesoConflictRate: number;
  pesoReplayBlocked: number;
  pesoDeadLetterRate: number;
  pesoAverageFlushDuration: number;
  healthScore: number;
};

export async function getPesoOperationalHealth(): Promise<PesoOperationalMetrics> {
  const counters = (await getSyncMeta<PesoCounters>(PESO_METRICS_KEY)) ?? {};
  const pesoPending = await listPesoPendingMutations();
  const allPending = await listPendingMutations();
  const pesoInQueue = allPending.filter((i) => isPesoProcedure(i.procedure)).length;
  const deadLetters = await countDeadLetters();
  const pesoDl = allPending.length === 0 ? 0 : deadLetters;
  const global = await getSyncMetrics();
  const baseHealth = await getSyncHealthScore();

  let healthScore = baseHealth;
  healthScore -= Math.min(25, pesoInQueue * 2);
  healthScore -= Math.min(15, avg(counters, "pesoConflictRate") * 3);
  healthScore = Math.max(0, Math.min(100, healthScore));

  return {
    pesoQueueSize: pesoPending.length,
    pesoConvergenceTime: avg(counters, "pesoConvergenceTime"),
    pesoConflictRate: avg(counters, "pesoConflictRate"),
    pesoReplayBlocked: avg(counters, "pesoReplayBlocked"),
    pesoDeadLetterRate: pesoDl,
    pesoAverageFlushDuration: global.averageFlushDuration,
    healthScore,
  };
}
