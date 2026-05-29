import { db, listPendingMutations, setSyncMeta, type PendingMutation } from "@/lib/offline-db";
import { emitSyncEvent } from "@/lib/sync-observability";
import {
  getSyncState,
  refreshSyncStateFromQueue,
  transitionSyncState,
} from "@/lib/sync-state-machine";
import { runAllInvariants } from "@/lib/sync-invariants";
import { deriveQueueStatus } from "@/lib/sync-types";

const RECOVERY_FLASH_KEY = "lastRecoveryFlashAt";

export type TransactionPhase =
  | "PREPARE"
  | "APPLY_LOCAL"
  | "SEND_SERVER"
  | "COMMIT"
  | "FINALIZE"
  | "ROLLBACK_RECOVERABLE";

export type SyncTransactionRecord = {
  id: string;
  phase: TransactionPhase;
  operationIds: string[];
  startedAt: number;
  updatedAt: number;
};

const ACTIVE_TX_KEY = "activeSyncTransaction";

export async function getActiveTransaction(): Promise<SyncTransactionRecord | undefined> {
  return db.syncTransactions.get(ACTIVE_TX_KEY);
}

export async function beginTransaction(operationIds: string[]): Promise<SyncTransactionRecord> {
  const tx: SyncTransactionRecord = {
    id: ACTIVE_TX_KEY,
    phase: "PREPARE",
    operationIds,
    startedAt: Date.now(),
    updatedAt: Date.now(),
  };
  await db.syncTransactions.put(tx);
  emitSyncEvent("transaction_started", { queueSize: operationIds.length });
  return tx;
}

export async function advancePhase(phase: TransactionPhase): Promise<void> {
  const tx = await getActiveTransaction();
  if (!tx) return;
  await db.syncTransactions.put({ ...tx, phase, updatedAt: Date.now() });
}

export async function finalizeTransaction(): Promise<void> {
  const tx = await getActiveTransaction();
  if (!tx) return;
  await db.syncTransactions.put({ ...tx, phase: "FINALIZE", updatedAt: Date.now() });
  await db.syncTransactions.delete(ACTIVE_TX_KEY);
}

export async function rollbackRecoverable(reason: string): Promise<void> {
  const tx = await getActiveTransaction();
  if (!tx) return;

  const pending = await listPendingMutations();
  for (const item of pending) {
    if (deriveQueueStatus(item) !== "syncing" || item.id == null) continue;
    await db.pendingMutations.update(item.id, {
      status: "pending",
      lastAttemptAt: Date.now(),
    });
  }

  await db.syncTransactions.put({
    ...tx,
    phase: "ROLLBACK_RECOVERABLE",
    updatedAt: Date.now(),
  });
  await db.syncTransactions.delete(ACTIVE_TX_KEY);
  emitSyncEvent("rollback_applied", { reason });
}

/** Recovery no boot: nunca deixar item eternamente em syncing. */
export async function recoverIncompleteTransactions(): Promise<number> {
  const nestedInFlush = getSyncState().state === "FLUSHING";
  if (!nestedInFlush) {
    await transitionSyncState("RECOVERING", "transaction_recovery");
  }

  try {
    const tx = await getActiveTransaction();
    const pending = await db.pendingMutations.toArray();
    let recovered = 0;

    for (const item of pending) {
      if (deriveQueueStatus(item) === "syncing" && item.id != null) {
        await db.pendingMutations.update(item.id, {
          status: "pending",
          ultimoErro: undefined,
        });
        recovered++;
      }
    }

    if (tx && tx.phase !== "FINALIZE") {
      emitSyncEvent("partial_commit_detected", {
        reason: tx.phase,
        queueSize: tx.operationIds.length,
      });
      await db.syncTransactions.delete(ACTIVE_TX_KEY);
      emitSyncEvent("transaction_recovered", { queueSize: recovered });
    } else if (recovered > 0) {
      emitSyncEvent("transaction_recovered", { queueSize: recovered });
    }

    if (recovered > 0) {
      void setSyncMeta(RECOVERY_FLASH_KEY, Date.now());
      emitSyncEvent("recovery_completed", { queueSize: recovered });
    }

    await runAllInvariants("recovery").catch(() => undefined);
    return recovered;
  } finally {
    if (!nestedInFlush) {
      await refreshSyncStateFromQueue("recovery_finished");
    }
  }
}

export function collectOperationIds(items: PendingMutation[]): string[] {
  return items.map((i) => i.operationId);
}
