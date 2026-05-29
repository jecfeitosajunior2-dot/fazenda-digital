/** Estados operacionais da fila offline (P1). */
export type QueueItemStatus =
  | "pending"
  | "syncing"
  | "synced"
  | "failed"
  | "conflict"
  | "skipped";

export type MutationOrigin = "offline" | "online";

export type SyncHistoryStatus = QueueItemStatus | "syncing";

export interface SyncAuditMeta {
  origem: MutationOrigin;
  deviceId: string;
  operationId: string;
  clientRequestId: string;
  criadoOfflineEm: number;
  retryCount: number;
  syncStatus: QueueItemStatus;
}

export interface SyncHistoryEntry {
  id?: number;
  operationId: string;
  clientRequestId: string;
  procedure: string;
  fazendaId?: string;
  status: SyncHistoryStatus;
  attemptedAt: number;
  syncedAt?: number;
  error?: string;
  retryCount: number;
  deviceId?: string;
}

export interface SyncMetaRecord {
  key: string;
  value: unknown;
  updatedAt: number;
}

export type DeadLetterStatus = "dead_letter" | "quarantined";

export interface DeadLetterRecord {
  id?: number;
  operationId: string;
  procedure: string;
  fazendaId?: string;
  originalPayload: unknown;
  originalPending: Record<string, unknown>;
  reason: string;
  status: DeadLetterStatus;
  quarantinedAt: number;
  metadata: {
    tentativas: number;
    ultimoErro?: string;
    deviceId?: string;
    clientRequestId: string;
    causalOrder: number;
  };
}

export interface FlushResult {
  enviadas: number;
  falhas: number;
  ignoradas: number;
  conflitos: number;
  travadas: number;
}

export interface QueueDashboard {
  pending: number;
  syncing: number;
  failed: number;
  conflict: number;
  travadas: number;
  total: number;
  syncedRecent: number;
  lastSyncAt: number | null;
  lastSyncResult: FlushResult | null;
  isFlushRunning: boolean;
}

export const MAX_AUTO_RETRIES = 5;
export const MAX_BACKOFF_MS = 30_000;
export const BASE_BACKOFF_MS = 1_000;
export const FLUSH_DEBOUNCE_MS = 400;

export function computeBackoffMs(retryCount: number): number {
  const exp = BASE_BACKOFF_MS * 2 ** Math.max(0, retryCount);
  return Math.min(MAX_BACKOFF_MS, exp);
}

export function deriveQueueStatus(item: {
  status?: QueueItemStatus;
  tentativas?: number;
  ultimoErro?: string;
}): QueueItemStatus {
  if (item.status === "conflict" || item.status === "skipped") return item.status;
  if (item.status === "syncing") return "syncing";
  const retries = item.tentativas ?? 0;
  if (retries >= MAX_AUTO_RETRIES) return "failed";
  if (retries > 0 && item.ultimoErro) return "failed";
  return item.status ?? "pending";
}

export function isStuckItem(item: { tentativas?: number; status?: QueueItemStatus }): boolean {
  return (item.tentativas ?? 0) >= MAX_AUTO_RETRIES || item.status === "failed";
}

function normalizeTs(v: unknown): string | null {
  if (v == null || v === "") return null;
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 19) : s;
}

/** Compara versão cliente vs servidor (updated_at). */
export function compareUpdatedAt(
  serverUpdatedAt: string | null | undefined,
  clientBaseUpdatedAt: string | null | undefined,
): boolean {
  const server = normalizeTs(serverUpdatedAt);
  const client = normalizeTs(clientBaseUpdatedAt);
  if (!client) return false;
  if (!server) return false;
  return server !== client;
}
