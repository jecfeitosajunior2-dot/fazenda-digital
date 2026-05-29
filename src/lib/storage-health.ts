import { db } from "@/lib/offline-db";
import { emitSyncEvent } from "@/lib/sync-observability";
import { deriveQueueStatus, MAX_AUTO_RETRIES } from "@/lib/sync-types";
import type { FazendaLocalData } from "@/lib/local-store";
import { snapshotCacheKey } from "@/lib/offline-cache";
import { processReconciliationQueue } from "@/lib/reconciliation-engine";
import { recoverIncompleteTransactions } from "@/lib/sync-transaction";
import { runAllInvariants } from "@/lib/sync-invariants";
import { scanAndQuarantineDeadLetters } from "@/lib/dead-letter-queue";
import { logger } from "@/lib/logger";

export type StorageHealthReport = {
  ok: boolean;
  issues: string[];
  fixes: string[];
};

export function isValidFazendaSnapshot(data: unknown): data is FazendaLocalData {
  if (!data || typeof data !== "object") return false;
  const d = data as Record<string, unknown>;
  return (
    Array.isArray(d.animais) &&
    Array.isArray(d.vendas) &&
    Array.isArray(d.custos) &&
    Array.isArray(d.pesagens)
  );
}

/**
 * Verifica e repara IndexedDB local sem travar o boot.
 * Backward-compatible: não apaga dados válidos.
 */
export async function runStorageHealthCheck(): Promise<StorageHealthReport> {
  const issues: string[] = [];
  const fixes: string[] = [];

  try {
    await db.open();
  } catch (err) {
    issues.push("indexeddb_open_failed");
    logger.error("storage_health_open_failed", { error: String(err) });
    return { ok: false, issues, fixes };
  }

  try {
    const pending = await db.pendingMutations.toArray();
    const byOp = new Map<string, typeof pending>();
    for (const item of pending) {
      const list = byOp.get(item.operationId) ?? [];
      list.push(item);
      byOp.set(item.operationId, list);
    }

    for (const [opId, dupes] of byOp) {
      if (dupes.length <= 1) continue;
      dupes.sort((a, b) => a.criadoEm - b.criadoEm);
      for (let i = 1; i < dupes.length; i++) {
        if (dupes[i].id != null) {
          await db.pendingMutations.delete(dupes[i].id!);
          fixes.push(`dedupe_pending:${opId}`);
        }
      }
      issues.push(`duplicate_operation:${opId}`);
      emitSyncEvent("duplicate_prevented", { operationId: opId, reason: "health_dedupe" });
    }

    for (const item of pending) {
      const derived = deriveQueueStatus(item);
      if (!item.status || item.status !== derived) {
        await db.pendingMutations.update(item.id!, { status: derived });
        fixes.push(`normalize_status:${item.operationId}`);
      }
      if ((item.tentativas ?? 0) >= MAX_AUTO_RETRIES && item.status !== "failed") {
        await db.pendingMutations.update(item.id!, { status: "failed" });
        fixes.push(`mark_failed:${item.operationId}`);
      }
    }

    const cacheRows = await db.cache.toArray();
    for (const row of cacheRows) {
      if (row.key.startsWith("fazenda-snapshot:") && !isValidFazendaSnapshot(row.data)) {
        await db.cache.delete(row.key);
        issues.push(`invalid_snapshot:${row.key}`);
        fixes.push(`removed_invalid_snapshot:${row.key}`);
      }
    }
  } catch (err) {
    issues.push("queue_scan_failed");
    emitSyncEvent("queue_corruption_detected", { reason: String(err) });
    logger.warn("storage_health_scan_failed", { error: String(err) });
  }

  try {
    const quarantined = await scanAndQuarantineDeadLetters();
    if (quarantined > 0) {
      fixes.push(`dead_letter:${quarantined}`);
    }
  } catch (err) {
    issues.push("dead_letter_scan_failed");
    logger.warn("storage_health_dl_failed", { error: String(err) });
  }

  try {
    await runAllInvariants("boot").catch(() => undefined);
  } catch (err) {
    issues.push("invariant_boot_failed");
    logger.warn("storage_health_invariants_failed", { error: String(err) });
  }

  try {
    const txRecovered = await recoverIncompleteTransactions();
    if (txRecovered > 0) {
      fixes.push(`transaction_recovery:${txRecovered}`);
    }
  } catch (err) {
    issues.push("transaction_recovery_failed");
    logger.warn("storage_health_tx_recovery_failed", { error: String(err) });
  }

  try {
    const reconciled = await processReconciliationQueue();
    if (reconciled > 0) {
      fixes.push(`reconciliation_queue:${reconciled}`);
    }
  } catch (err) {
    issues.push("reconciliation_queue_failed");
    logger.warn("storage_health_reconcile_failed", { error: String(err) });
  }

  if (fixes.length > 0) {
    emitSyncEvent("recovery_applied", { reason: fixes.join(","), queueSize: fixes.length });
  }

  return { ok: issues.length === 0, issues, fixes };
}

/** Limpa snapshot inválido de uma fazenda (sem afetar servidor). */
export async function repairFazendaSnapshotCache(fazendaId: string): Promise<boolean> {
  const key = snapshotCacheKey(fazendaId);
  const row = await db.cache.get(key);
  if (!row) return false;
  if (isValidFazendaSnapshot(row.data)) return true;
  await db.cache.delete(key);
  return false;
}
