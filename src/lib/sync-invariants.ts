import { db, getPendingIntegritySummary, listPendingMutations } from "@/lib/offline-db";
import { isLocalTempId } from "@/lib/idempotency";
import { listMappings } from "@/lib/local-entity-mappings";
import { emitSyncEvent } from "@/lib/sync-observability";
import { canStartFlush, getSyncState } from "@/lib/sync-state-machine";
import { getActiveTransaction } from "@/lib/sync-transaction";
import { deriveQueueStatus, isStuckItem } from "@/lib/sync-types";
import { isFlushActive, transitionSyncState } from "@/lib/sync-state-machine";

export type InvariantContext =
  | "boot"
  | "pre_flush"
  | "post_flush"
  | "recovery"
  | "reconciliation"
  | "compaction"
  | "dev";

export type InvariantViolation = {
  name: string;
  message: string;
};

export type InvariantReport = {
  ok: boolean;
  context: InvariantContext;
  violations: InvariantViolation[];
};

const STUCK_SYNCING_MS = 5 * 60 * 1000;
const isDev = import.meta.env.DEV;

function fail(name: string, message: string): InvariantViolation {
  return { name, message };
}

export function assertNoParallelFlush(): InvariantViolation | null {
  const state = getSyncState();
  if (state.state === "FLUSHING" && !isFlushActive()) {
    return fail("assertNoParallelFlush", "FLUSHING sem flush ativo (zumbi)");
  }
  if (isFlushActive() && state.state !== "FLUSHING" && state.state !== "RECONCILING") {
    return fail("assertNoParallelFlush", `flush ativo com estado ${state.state}`);
  }
  return null;
}

export async function assertHealthyHasNoPending(): Promise<InvariantViolation | null> {
  const state = getSyncState();
  if (state.state !== "HEALTHY") return null;
  const summary = await getPendingIntegritySummary();
  if (summary.pending > 0) {
    return fail("assertHealthyHasNoPending", `HEALTHY com ${summary.pending} pending`);
  }
  if (summary.conflict > 0) {
    return fail("assertHealthyHasNoPending", `HEALTHY com ${summary.conflict} conflict`);
  }
  return null;
}

export function assertRecoveryBlocksFlush(): InvariantViolation | null {
  const state = getSyncState();
  if (state.state === "RECOVERING" && isFlushActive()) {
    return fail("assertRecoveryBlocksFlush", "flush durante RECOVERING");
  }
  if (state.state === "RECOVERING" && canStartFlush()) {
    return fail("assertRecoveryBlocksFlush", "canStartFlush true durante RECOVERING");
  }
  return null;
}

export async function assertNoStuckSyncing(): Promise<InvariantViolation | null> {
  const now = Date.now();
  const itens = await db.pendingMutations.toArray();
  for (const item of itens) {
    if (deriveQueueStatus(item) !== "syncing") continue;
    const age = now - (item.lastAttemptAt ?? item.criadoEm);
    if (age > STUCK_SYNCING_MS && !isFlushActive()) {
      emitSyncEvent("stuck_sync_detected", { operationId: item.operationId });
      return fail(
        "assertNoStuckSyncing",
        `item ${item.operationId} em syncing há ${Math.round(age / 1000)}s sem flush`,
      );
    }
  }
  return null;
}

export async function assertNoDuplicateMappings(): Promise<InvariantViolation | null> {
  const mappings = await listMappings();
  const byLocal = new Map<string, number>();
  for (const m of mappings) {
    byLocal.set(m.localId, (byLocal.get(m.localId) ?? 0) + 1);
  }
  for (const [localId, count] of byLocal) {
    if (count > 1) {
      emitSyncEvent("duplicate_mapping_blocked", { reason: "invariant_duplicate_local" });
      return fail("assertNoDuplicateMappings", `localId duplicado: ${localId}`);
    }
  }
  return null;
}

export async function assertNoOrphanQueueReferences(): Promise<InvariantViolation | null> {
  const mappings = await listMappings();
  const map = new Map(mappings.map((m) => [m.localId, m.serverId]));
  const itens = await listPendingMutations();

  for (const item of itens) {
    const p = item.payload as Record<string, unknown> | undefined;
    if (!p) continue;
    const animalId = String(p.animal_id ?? (p.patch as Record<string, unknown> | undefined)?.animal_id ?? "");
    if (!animalId || !isLocalTempId(animalId)) continue;
    if (map.has(animalId)) continue;
    const waiting = String(item.ultimoErro ?? "").includes("Aguardando");
    if (waiting) continue;
    if (item.procedure.startsWith("pesagens.")) continue;
    emitSyncEvent("orphan_reference_detected", { operationId: item.operationId, procedure: item.procedure });
    return fail(
      "assertNoOrphanQueueReferences",
      `referência órfã ${animalId} em ${item.operationId}`,
    );
  }
  return null;
}

export async function assertValidQueueCompaction(): Promise<InvariantViolation | null> {
  const itens = await db.pendingMutations.toArray();
  const byOp = new Map<string, number>();
  for (const item of itens) {
    byOp.set(item.operationId, (byOp.get(item.operationId) ?? 0) + 1);
  }
  for (const [opId, count] of byOp) {
    if (count > 1) {
      emitSyncEvent("invalid_queue_state", { operationId: opId, reason: "duplicate_operation_id" });
      return fail("assertValidQueueCompaction", `operationId duplicado na fila: ${opId}`);
    }
  }
  return null;
}

export async function assertTransactionConsistency(): Promise<InvariantViolation | null> {
  const tx = await getActiveTransaction();
  const syncing = (await db.pendingMutations.toArray()).filter(
    (i) => deriveQueueStatus(i) === "syncing",
  );

  if (tx && tx.phase !== "FINALIZE" && !isSyncRunning()) {
    emitSyncEvent("transaction_inconsistency", { reason: tx.phase });
    return fail("assertTransactionConsistency", `transação órfã em fase ${tx.phase}`);
  }

  if (syncing.length > 0 && !isFlushActive() && !tx) {
    emitSyncEvent("transaction_inconsistency", { reason: "syncing_without_tx" });
    return fail(
      "assertTransactionConsistency",
      `${syncing.length} item(ns) syncing sem flush/transação`,
    );
  }
  return null;
}

const ALL_CHECKS: Array<(ctx: InvariantContext) => InvariantViolation | null | Promise<InvariantViolation | null>> = [
  () => assertNoParallelFlush(),
  () => assertRecoveryBlocksFlush(),
  () => assertHealthyHasNoPending(),
  () => assertNoStuckSyncing(),
  () => assertNoDuplicateMappings(),
  () => assertNoOrphanQueueReferences(),
  () => assertValidQueueCompaction(),
  () => assertTransactionConsistency(),
];

export async function runAllInvariants(
  context: InvariantContext,
  opts?: { throwOnViolation?: boolean },
): Promise<InvariantReport> {
  const violations: InvariantViolation[] = [];

  for (const check of ALL_CHECKS) {
    const v = await check(context);
    if (v) violations.push(v);
  }

  if (violations.length > 0) {
    for (const v of violations) {
      emitSyncEvent("invariant_failed", { reason: `${v.name}:${v.message}` });
    }
    if (!isDev) {
      await transitionSyncState("DEGRADED", `invariant:${context}`);
    }
  }

  const shouldThrow = opts?.throwOnViolation ?? isDev;
  if (shouldThrow && violations.length > 0) {
    const msg = violations.map((v) => `${v.name}: ${v.message}`).join("; ");
    throw new Error(`[sync-invariants:${context}] ${msg}`);
  }

  return { ok: violations.length === 0, context, violations };
}
