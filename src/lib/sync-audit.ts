import { getDeviceId } from "@/lib/sync-device";
import type { MutationOrigin, QueueItemStatus, SyncAuditMeta } from "@/lib/sync-types";

export function buildAuditMeta(input: {
  operationId: string;
  clientRequestId: string;
  origem?: MutationOrigin;
  retryCount?: number;
  syncStatus?: QueueItemStatus;
  criadoOfflineEm?: number;
}): SyncAuditMeta {
  return {
    origem: input.origem ?? "offline",
    deviceId: getDeviceId(),
    operationId: input.operationId,
    clientRequestId: input.clientRequestId,
    criadoOfflineEm: input.criadoOfflineEm ?? Date.now(),
    retryCount: input.retryCount ?? 0,
    syncStatus: input.syncStatus ?? "pending",
  };
}

export function enrichPayloadWithAudit(
  payload: unknown,
  audit: SyncAuditMeta,
  extra?: Record<string, unknown>,
): unknown {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return payload;
  }
  return {
    ...payload,
    clientRequestId: audit.clientRequestId,
    operationId: audit.operationId,
    _audit: audit,
    ...extra,
  };
}

/** Campos de auditoria para entidades locais (UI / merge — não vão ao Supabase). */
export function localEntityAuditFields(audit: Partial<SyncAuditMeta>) {
  return {
    _operationId: audit.operationId,
    _clientRequestId: audit.clientRequestId,
    _deviceId: audit.deviceId,
    _origem: audit.origem,
    _retryCount: audit.retryCount,
  };
}
