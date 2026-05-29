import Dexie, { type Table } from "dexie";
import {
  buildIdempotencyKey,
  buildOperationId,
} from "@/lib/idempotency";
import { buildAuditMeta, enrichPayloadWithAudit } from "@/lib/sync-audit";
import { buildBaseSnapshot } from "@/lib/sync-versioning";
import { emitSyncEvent } from "@/lib/sync-observability";
import type { SyncTransactionRecord } from "@/lib/sync-transaction";
import type {
  FlushResult,
  QueueDashboard,
  QueueItemStatus,
  SyncHistoryEntry,
  SyncMetaRecord,
} from "@/lib/sync-types";
import {
  deriveQueueStatus,
  isStuckItem,
  MAX_AUTO_RETRIES,
} from "@/lib/sync-types";
import type { LocalEntityMapping, ReconcileQueueItem } from "@/lib/local-entity-mappings";
import type { DeadLetterRecord } from "@/lib/sync-types";

/**
 * Banco IndexedDB local da Fazenda Digital.
 * Fila offline + cache + idempotência + histórico operacional (P1).
 */

export interface PendingMutation {
  id?: number;
  operationId: string;
  idempotencyKey: string;
  clientRequestId: string;
  procedure: string;
  payload: unknown;
  fazendaId?: string;
  criadoEm: number;
  tentativas: number;
  ultimoErro?: string;
  /** P1: estado operacional */
  status?: QueueItemStatus;
  lastAttemptAt?: number;
  syncedAt?: number;
  createdOfflineAt?: number;
  deviceId?: string;
  origem?: "offline" | "online";
  /** P2.1: snapshot do servidor no enqueue */
  baseUpdatedAt?: string | null;
  baseVersion?: string;
}

export interface ProcessedOperation {
  operationId: string;
  clientRequestId: string;
  procedure: string;
  fazendaId?: string;
  processedAt: number;
  resultMeta?: Record<string, unknown>;
}

export interface CachedRecord {
  key: string;
  data: unknown;
  atualizadoEm: number;
}

export interface PendingIntegritySummary {
  total: number;
  comFalha: number;
  criticos: number;
  oldestPendingAt: number | null;
  failed: number;
  conflict: number;
  travadas: number;
  pending: number;
}

export type EnqueueResult = {
  clientRequestId: string;
  operationId: string;
  idempotencyKey: string;
  deduped: boolean;
  alreadyProcessed: boolean;
};

class FazendaDB extends Dexie {
  pendingMutations!: Table<PendingMutation, number>;
  processedOperations!: Table<ProcessedOperation, string>;
  cache!: Table<CachedRecord, string>;
  syncHistory!: Table<SyncHistoryEntry, number>;
  syncMeta!: Table<SyncMetaRecord, string>;
  localEntityMappings!: Table<LocalEntityMapping, string>;
  reconciliationQueue!: Table<ReconcileQueueItem, number>;
  syncTransactions!: Table<SyncTransactionRecord, string>;
  deadLetterQueue!: Table<DeadLetterRecord, number>;

  constructor() {
    super("fazenda-digital");
    this.version(1).stores({
      pendingMutations: "++id, clientRequestId, procedure, criadoEm",
      cache: "&key, atualizadoEm",
    });
    this.version(2).stores({
      pendingMutations: "++id, clientRequestId, procedure, criadoEm, tentativas",
      cache: "&key, atualizadoEm",
    });
    this.version(3).stores({
      pendingMutations:
        "++id, &operationId, clientRequestId, procedure, criadoEm, tentativas, fazendaId",
      processedOperations: "&operationId, clientRequestId, procedure, processedAt",
      cache: "&key, atualizadoEm",
    });
    this.version(4)
      .stores({
        pendingMutations:
          "++id, &operationId, status, clientRequestId, procedure, criadoEm, tentativas, fazendaId, lastAttemptAt",
        processedOperations: "&operationId, clientRequestId, procedure, processedAt",
        cache: "&key, atualizadoEm",
        syncHistory: "++id, operationId, status, attemptedAt, procedure",
        syncMeta: "&key",
      })
      .upgrade(async (tx) => {
        await tx
          .table("pendingMutations")
          .toCollection()
          .modify((m: PendingMutation) => {
            m.createdOfflineAt = m.createdOfflineAt ?? m.criadoEm;
            m.status = deriveQueueStatus(m);
          });
      });
    this.version(5).stores({
      pendingMutations:
        "++id, &operationId, status, clientRequestId, procedure, criadoEm, tentativas, fazendaId, lastAttemptAt",
      processedOperations: "&operationId, clientRequestId, procedure, processedAt",
      cache: "&key, atualizadoEm",
      syncHistory: "++id, operationId, status, attemptedAt, procedure",
      syncMeta: "&key",
      localEntityMappings: "&localId, serverId, entityType, fazendaId, syncedAt",
      reconciliationQueue: "++id, localId, fazendaId, criadoEm",
    });
    this.version(6).stores({
      pendingMutations:
        "++id, &operationId, status, clientRequestId, procedure, criadoEm, tentativas, fazendaId, lastAttemptAt, baseVersion",
      processedOperations: "&operationId, clientRequestId, procedure, processedAt",
      cache: "&key, atualizadoEm",
      syncHistory: "++id, operationId, status, attemptedAt, procedure",
      syncMeta: "&key",
      localEntityMappings: "&localId, serverId, entityType, fazendaId, syncedAt",
      reconciliationQueue: "++id, localId, fazendaId, criadoEm",
      syncTransactions: "&id, phase, startedAt",
    });
    this.version(7).stores({
      pendingMutations:
        "++id, &operationId, status, clientRequestId, procedure, criadoEm, tentativas, fazendaId, lastAttemptAt, baseVersion",
      processedOperations: "&operationId, clientRequestId, procedure, processedAt",
      cache: "&key, atualizadoEm",
      syncHistory: "++id, operationId, status, attemptedAt, procedure",
      syncMeta: "&key",
      localEntityMappings: "&localId, serverId, entityType, fazendaId, syncedAt",
      reconciliationQueue: "++id, localId, fazendaId, criadoEm",
      syncTransactions: "&id, phase, startedAt",
      deadLetterQueue: "++id, &operationId, quarantinedAt, status, fazendaId, procedure",
    });
  }
}

export const db = new FazendaDB();

export function newClientRequestId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function isOperationProcessed(operationId: string): Promise<boolean> {
  const row = await db.processedOperations.get(operationId);
  return !!row;
}

export async function markOperationProcessed(
  operationId: string,
  meta: Omit<ProcessedOperation, "operationId" | "processedAt">,
): Promise<void> {
  await db.processedOperations.put({
    operationId,
    processedAt: Date.now(),
    ...meta,
  });
}

export async function findPendingByOperationId(
  operationId: string,
): Promise<PendingMutation | undefined> {
  return db.pendingMutations.where("operationId").equals(operationId).first();
}

export async function appendSyncHistory(entry: Omit<SyncHistoryEntry, "id">): Promise<void> {
  await db.syncHistory.add(entry);
  const count = await db.syncHistory.count();
  if (count > 500) {
    const oldest = await db.syncHistory.orderBy("attemptedAt").limit(count - 400).primaryKeys();
    await db.syncHistory.bulkDelete(oldest);
  }
}

export async function getSyncMeta<T>(key: string): Promise<T | undefined> {
  const row = await db.syncMeta.get(key);
  return row?.value as T | undefined;
}

export async function setSyncMeta(key: string, value: unknown): Promise<void> {
  await db.syncMeta.put({ key, value, updatedAt: Date.now() });
}

const LAST_FLUSH_KEY = "lastFlush";

export async function saveLastFlushResult(result: FlushResult): Promise<void> {
  await setSyncMeta(LAST_FLUSH_KEY, {
    at: Date.now(),
    ...result,
  });
}

export async function getLastFlushMeta(): Promise<{ at: number } & FlushResult | null> {
  const v = await getSyncMeta<{ at: number } & FlushResult>(LAST_FLUSH_KEY);
  return v ?? null;
}

/**
 * Enfileira mutação com idempotência forte.
 * Mesmo operationId → no máximo um item na fila; se já processado, não reenfileira.
 */
export async function enqueueMutation(
  procedure: string,
  payload: unknown,
  opts?: {
    fazendaId?: string;
    idempotencyKey?: string;
    operationId?: string;
    clientRequestId?: string;
    origem?: "offline" | "online";
    baseUpdatedAt?: string | null;
    baseVersion?: string;
  },
): Promise<EnqueueResult> {
  const fazendaId = opts?.fazendaId ?? extractFazendaId(payload);
  const idempotencyKey =
    opts?.idempotencyKey ??
    (fazendaId ? buildIdempotencyKey(procedure, fazendaId, payload) : procedure);
  const operationId =
    opts?.operationId ??
    (fazendaId
      ? buildOperationId(procedure, fazendaId, payload, idempotencyKey)
      : `${procedure}::${idempotencyKey}`);

  if (await isOperationProcessed(operationId)) {
    emitSyncEvent("replay_blocked", { operationId, procedure, reason: "already_processed" });
    return {
      clientRequestId: opts?.clientRequestId ?? operationId,
      operationId,
      idempotencyKey,
      deduped: true,
      alreadyProcessed: true,
    };
  }

  const existing = await findPendingByOperationId(operationId);
  if (existing) {
    emitSyncEvent("duplicate_prevented", { operationId, procedure });
    return {
      clientRequestId: existing.clientRequestId,
      operationId: existing.operationId,
      idempotencyKey: existing.idempotencyKey,
      deduped: true,
      alreadyProcessed: false,
    };
  }

  const clientRequestId = opts?.clientRequestId ?? newClientRequestId();
  const audit = buildAuditMeta({
    operationId,
    clientRequestId,
    origem: opts?.origem ?? "offline",
  });
  const snapshot =
    opts?.baseVersion != null
      ? {
          baseUpdatedAt: opts.baseUpdatedAt ?? null,
          baseVersion: opts.baseVersion,
        }
      : buildBaseSnapshot(opts?.baseUpdatedAt);

  const extra: Record<string, unknown> = {
    baseUpdatedAt: snapshot.baseUpdatedAt,
    baseVersion: snapshot.baseVersion,
  };
  const payloadWithMeta = enrichPayloadWithAudit(payload, audit, extra);

  await db.pendingMutations.add({
    operationId,
    idempotencyKey,
    clientRequestId,
    procedure,
    payload: payloadWithMeta,
    fazendaId,
    criadoEm: Date.now(),
    createdOfflineAt: Date.now(),
    tentativas: 0,
    status: "pending",
    deviceId: audit.deviceId,
    origem: audit.origem,
    baseUpdatedAt: snapshot.baseUpdatedAt,
    baseVersion: snapshot.baseVersion,
  });

  return {
    clientRequestId,
    operationId,
    idempotencyKey,
    deduped: false,
    alreadyProcessed: false,
  };
}

function extractFazendaId(payload: unknown): string | undefined {
  if (payload && typeof payload === "object" && "fazenda_id" in payload) {
    const id = (payload as { fazenda_id?: string }).fazenda_id;
    return id ?? undefined;
  }
  return undefined;
}

export async function countPending(): Promise<number> {
  return db.pendingMutations.count();
}

export async function listPendingMutations(): Promise<PendingMutation[]> {
  const lista = await db.pendingMutations.toArray();
  return lista.sort((a, b) => a.criadoEm - b.criadoEm);
}

export async function listSyncHistory(limit = 50): Promise<SyncHistoryEntry[]> {
  const rows = await db.syncHistory.orderBy("attemptedAt").reverse().limit(limit).toArray();
  return rows;
}

export async function getPendingIntegritySummary(): Promise<PendingIntegritySummary> {
  const itens = await db.pendingMutations.toArray();
  const total = itens.length;
  let pending = 0;
  let failed = 0;
  let conflict = 0;
  let travadas = 0;
  for (const i of itens) {
    const st = deriveQueueStatus(i);
    if (st === "pending") pending++;
    if (st === "failed") failed++;
    if (st === "conflict") conflict++;
    if (isStuckItem(i)) travadas++;
  }
  const comFalha = itens.filter((i) => (i.tentativas ?? 0) > 0).length;
  const criticos = travadas;
  const oldestPendingAt =
    total > 0 ? itens.reduce((min, i) => Math.min(min, i.criadoEm), itens[0].criadoEm) : null;
  return { total, comFalha, criticos, oldestPendingAt, failed, conflict, travadas, pending };
}

export async function retryQueueItem(id: number): Promise<boolean> {
  const item = await db.pendingMutations.get(id);
  if (!item) return false;
  await db.pendingMutations.update(id, {
    status: "pending",
    tentativas: 0,
    ultimoErro: undefined,
    lastAttemptAt: undefined,
  });
  return true;
}

export async function retryAllFailed(): Promise<number> {
  const itens = await db.pendingMutations.toArray();
  let n = 0;
  for (const item of itens) {
    const st = deriveQueueStatus(item);
    if (st !== "failed" && st !== "conflict") continue;
    if (item.id == null) continue;
    await db.pendingMutations.update(item.id, {
      status: "pending",
      tentativas: 0,
      ultimoErro: undefined,
      lastAttemptAt: undefined,
    });
    n++;
  }
  return n;
}

export async function clearFailedQueueItem(id: number): Promise<void> {
  await db.pendingMutations.delete(id);
}

export async function getQueueDashboard(isFlushRunning: boolean): Promise<QueueDashboard> {
  const summary = await getPendingIntegritySummary();
  const last = await getLastFlushMeta();
  const since = Date.now() - 24 * 60 * 60 * 1000;
  const syncedRecent = await db.syncHistory
    .where("attemptedAt")
    .above(since)
    .filter((h) => h.status === "synced" || h.status === "skipped")
    .count();

  return {
    pending: summary.pending,
    syncing: isFlushRunning ? 1 : 0,
    failed: summary.failed,
    conflict: summary.conflict,
    travadas: summary.travadas,
    total: summary.total,
    syncedRecent,
    lastSyncAt: last?.at ?? null,
    lastSyncResult: last
      ? {
          enviadas: last.enviadas,
          falhas: last.falhas,
          ignoradas: last.ignoradas,
          conflitos: last.conflitos ?? 0,
          travadas: last.travadas ?? 0,
        }
      : null,
    isFlushRunning,
  };
}

export async function setCache(key: string, data: unknown) {
  await db.cache.put({ key, data, atualizadoEm: Date.now() });
}

export async function getCache<T = unknown>(key: string): Promise<T | undefined> {
  const row = await db.cache.get(key);
  return row?.data as T | undefined;
}

export { MAX_AUTO_RETRIES };
