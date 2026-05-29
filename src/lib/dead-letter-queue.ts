import { db, appendSyncHistory, type PendingMutation } from "@/lib/offline-db";
import { emitSyncEvent } from "@/lib/sync-observability";
import type { DeadLetterRecord, DeadLetterStatus } from "@/lib/sync-types";

export type { DeadLetterRecord, DeadLetterStatus };

export async function listDeadLetters(): Promise<DeadLetterRecord[]> {
  return db.deadLetterQueue.orderBy("quarantinedAt").reverse().toArray();
}

export async function inspectDeadLetter(id: number): Promise<DeadLetterRecord | undefined> {
  return db.deadLetterQueue.get(id);
}

export async function countDeadLetters(): Promise<number> {
  return db.deadLetterQueue.count();
}

/** Move operação para quarentena — nunca apaga payload original. */
export async function moveToDeadLetter(
  item: PendingMutation,
  reason: string,
  status: DeadLetterStatus = "dead_letter",
): Promise<number> {
  if (item.id == null) throw new Error("pending item sem id");

  const record: DeadLetterRecord = {
    operationId: item.operationId,
    procedure: item.procedure,
    fazendaId: item.fazendaId,
    originalPayload: item.payload,
    originalPending: { ...item } as Record<string, unknown>,
    reason,
    status,
    quarantinedAt: Date.now(),
    metadata: {
      tentativas: item.tentativas ?? 0,
      ultimoErro: item.ultimoErro,
      deviceId: item.deviceId,
      clientRequestId: item.clientRequestId,
      causalOrder: item.criadoEm,
    },
  };

  const dlId = await db.deadLetterQueue.add(record);
  await db.pendingMutations.delete(item.id);

  await appendSyncHistory({
    operationId: item.operationId,
    clientRequestId: item.clientRequestId,
    procedure: item.procedure,
    fazendaId: item.fazendaId,
    status: "failed",
    attemptedAt: Date.now(),
    error: `dead_letter:${reason}`,
    retryCount: item.tentativas ?? 0,
    deviceId: item.deviceId,
  });

  emitSyncEvent(status === "quarantined" ? "operation_quarantined" : "dead_letter_created", {
    operationId: item.operationId,
    procedure: item.procedure,
    reason,
  });

  return dlId;
}

/** Restaura item da quarentena para a fila pending. */
export async function restoreDeadLetter(dlId: number): Promise<boolean> {
  const record = await db.deadLetterQueue.get(dlId);
  if (!record) return false;

  const pending = record.originalPending as PendingMutation;
  await db.pendingMutations.add({
    ...pending,
    status: "pending",
    tentativas: 0,
    ultimoErro: undefined,
    lastAttemptAt: undefined,
  });
  await db.deadLetterQueue.delete(dlId);

  emitSyncEvent("dead_letter_restored", {
    operationId: record.operationId,
    procedure: record.procedure,
  });

  return true;
}

/** Escaneia fila e move candidatos irrecuperáveis. */
export async function scanAndQuarantineDeadLetters(): Promise<number> {
  const { deriveQueueStatus, isStuckItem, MAX_AUTO_RETRIES } = await import("@/lib/sync-types");
  const itens = await db.pendingMutations.toArray();
  let moved = 0;

  for (const item of itens) {
    const st = deriveQueueStatus(item);
    let reason: string | null = null;

    if (isStuckItem(item) && (item.tentativas ?? 0) >= MAX_AUTO_RETRIES) {
      reason = "retry_exhausted";
    } else if (st === "failed" && String(item.ultimoErro ?? "").includes("procedure inválida")) {
      reason = "invalid_procedure";
    } else if (st === "conflict" && (item.tentativas ?? 0) >= 3) {
      reason = "persistent_conflict";
    } else if (!item.payload || typeof item.payload !== "object") {
      reason = "corrupt_payload";
    }

    if (!reason || item.id == null) continue;
    await moveToDeadLetter(item, reason, reason === "corrupt_payload" ? "quarantined" : "dead_letter");
    moved++;
  }

  return moved;
}
