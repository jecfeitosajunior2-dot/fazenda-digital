import { countDeadLetters } from "@/lib/dead-letter-queue";
import { getPendingIntegritySummary, getSyncMeta, setSyncMeta } from "@/lib/offline-db";
import { getSyncState } from "@/lib/sync-state-machine";
import { getAutoMergeCount } from "@/lib/conflict-resolution";

export type SyncMetrics = {
  averageFlushDuration: number;
  reconciliationLatency: number;
  queueGrowthRate: number;
  recoverySuccessRate: number;
  conflictRate: number;
  autoMergeRate: number;
  deadLetterRate: number;
  replayBlockedRate: number;
  degradedSessions: number;
  averageConvergenceTime: number;
  lastFlushAt: number | null;
  healthScore: number;
};

type MetricCounters = Record<string, { sum: number; count: number; last?: number }>;

const METRICS_KEY = "syncMetricsCounters";
const FLUSH_DURATIONS_KEY = "syncFlushDurations";

export async function recordMetric(name: string, value: number): Promise<void> {
  const counters = (await getSyncMeta<MetricCounters>(METRICS_KEY)) ?? {};
  const prev = counters[name] ?? { sum: 0, count: 0 };
  counters[name] = {
    sum: prev.sum + value,
    count: prev.count + 1,
    last: value,
  };
  await setSyncMeta(METRICS_KEY, counters);
}

export async function recordFlushDuration(ms: number): Promise<void> {
  await recordMetric("averageFlushDuration", ms);
  const durations = (await getSyncMeta<number[]>(FLUSH_DURATIONS_KEY)) ?? [];
  durations.push(ms);
  await setSyncMeta(FLUSH_DURATIONS_KEY, durations.slice(-50));
}

function avg(counters: MetricCounters, key: string): number {
  const c = counters[key];
  if (!c || c.count === 0) return 0;
  return Math.round(c.sum / c.count);
}

export async function getSyncMetrics(): Promise<SyncMetrics> {
  const counters = (await getSyncMeta<MetricCounters>(METRICS_KEY)) ?? {};
  const durations = (await getSyncMeta<number[]>(FLUSH_DURATIONS_KEY)) ?? [];
  const summary = await getPendingIntegritySummary();
  const deadLetters = await countDeadLetters();
  const autoMerged = await getAutoMergeCount();
  const lastFlush = await getSyncMeta<number>("lastFlushAt");

  const averageFlushDuration =
    durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : avg(counters, "averageFlushDuration");

  const healthScore = await getSyncHealthScore();

  return {
    averageFlushDuration,
    reconciliationLatency: avg(counters, "reconciliationLatency"),
    queueGrowthRate: avg(counters, "queueGrowthRate"),
    recoverySuccessRate: avg(counters, "recoverySuccessRate"),
    conflictRate: summary.conflict,
    autoMergeRate: autoMerged,
    deadLetterRate: deadLetters,
    replayBlockedRate: avg(counters, "replayBlockedRate"),
    degradedSessions: avg(counters, "degradedSessions"),
    averageConvergenceTime: avg(counters, "averageConvergenceTime"),
    lastFlushAt: lastFlush ?? null,
    healthScore,
  };
}

/** Score operacional 0–100. */
export async function getSyncHealthScore(): Promise<number> {
  const summary = await getPendingIntegritySummary();
  const deadLetters = await countDeadLetters();
  const state = getSyncState().state;

  let score = 100;

  score -= Math.min(30, summary.pending * 2);
  score -= Math.min(25, summary.conflict * 5);
  score -= Math.min(20, summary.failed * 4);
  score -= Math.min(15, summary.travadas * 5);
  score -= Math.min(20, deadLetters * 4);

  if (state === "DEGRADED") score -= 15;
  if (state === "RECOVERING" || state === "FLUSHING") score -= 5;
  if (state === "OFFLINE") score = Math.max(score, 70);

  return Math.max(0, Math.min(100, score));
}
