import {
  appendSyncHistory,
  db,
  findPendingByOperationId,
  getQueueDashboard,
  isOperationProcessed,
  listPendingMutations,
  markOperationProcessed,
  retryAllFailed,
  retryQueueItem,
  clearFailedQueueItem,
  saveLastFlushResult,
  type PendingMutation,
  MAX_AUTO_RETRIES,
} from "./offline-db";
import { supabase } from "@/integrations/supabase/client";
import { attemptAutoResolveConflict } from "@/lib/conflict-resolution";
import { detectSyncConflict } from "@/lib/sync-conflict";
import { compactPendingOperations } from "@/lib/queue-compaction";
import { detectStaleMutation } from "@/lib/sync-versioning";
import { emitSyncEvent } from "@/lib/sync-observability";
import {
  advancePhase,
  beginTransaction,
  collectOperationIds,
  finalizeTransaction,
  recoverIncompleteTransactions,
  rollbackRecoverable,
} from "@/lib/sync-transaction";
import {
  computeBackoffMs,
  deriveQueueStatus,
  FLUSH_DEBOUNCE_MS,
  type FlushResult,
  isStuckItem,
} from "@/lib/sync-types";
import {
  onEntityReconciled,
  processReconciliationQueue,
  resolveAnimalIdForPayload,
} from "@/lib/reconciliation-engine";
import { isLocalTempId } from "@/lib/idempotency";
import { logger } from "@/lib/logger";
import {
  canStartFlush,
  getSyncState,
  refreshSyncStateFromQueue,
  setFlushActive,
  transitionSyncState,
} from "@/lib/sync-state-machine";
import { runAllInvariants } from "@/lib/sync-invariants";
import { scanAndQuarantineDeadLetters } from "@/lib/dead-letter-queue";
import { recordFlushDuration } from "@/lib/sync-metrics";
import { setSyncMeta } from "@/lib/offline-db";
import { installAppLifecycle } from "@/lib/app-lifecycle";
import {
  assertPesoCausality,
  emitPesoSyncCompleted,
  emitPesoSyncStarted,
  listPesoPendingMutations,
} from "@/lib/peso/peso-queue";
import { evaluatePesoConflict } from "@/lib/peso/peso-conflicts";
import { isPesoProcedure } from "@/lib/peso/peso-operation-model";
import { recordPesoMetric } from "@/lib/peso/peso-metrics";

type HandlerResult = { skipped?: boolean; resultId?: string };

const SUPABASE_HANDLERS: Record<string, (payload: Record<string, unknown>) => Promise<HandlerResult>> = {
  "animais.criar": async (payload) => {
    const fazendaId = String(payload.fazenda_id ?? "");
    const localTempId = String(payload._localTempId ?? "");
    const brinco = String(payload.brinco ?? "").trim();
    if (fazendaId && brinco) {
      const existente = await acharAnimal(fazendaId, brinco);
      if (existente) {
        if (localTempId && isLocalTempId(localTempId)) {
          await onEntityReconciled("animal", localTempId, existente.id, fazendaId);
        }
        return { skipped: true, resultId: existente.id };
      }
    }
    const insertPayload = stripMeta(payload);
    const { data, error } = await supabase.from("animais").insert([insertPayload]).select("id").single();
    if (error) throw error;
    if (data?.id && localTempId && isLocalTempId(localTempId)) {
      await onEntityReconciled("animal", localTempId, data.id, fazendaId);
    }
    const peso = Number(payload.peso_atual);
    if (data?.id && Number.isFinite(peso) && peso > 0) {
      const dataPes =
        (insertPayload.dados_extra as Record<string, unknown> | undefined)?.data_pesagem ??
        new Date().toISOString().slice(0, 10);
      const { error: pesagemError } = await supabase.from("pesagens").insert([
        {
          fazenda_id: payload.fazenda_id,
          animal_id: data.id,
          data: dataPes,
          peso,
          observacao: "Pesagem inicial do lançamento offline",
        },
      ]);
      if (pesagemError) throw pesagemError;
    }
    return { resultId: data?.id };
  },
  "animais.atualizar": async (payload) => {
    const patch = { ...(payload.patch as Record<string, unknown>) };
    delete patch.baseUpdatedAt;
    delete patch.baseVersion;
    const { error } = await supabase.from("animais").update(patch).eq("id", payload.id);
    if (error) throw error;
    return { resultId: String(payload.id) };
  },
  "animais.excluir": async (payload) => {
    const { error } = await supabase.from("animais").delete().eq("id", payload.id);
    if (error) throw error;
    return {};
  },
  "rfid_leituras.insert": async (payload) => {
    const row = stripMeta(payload);
    if (row.animal_id && isLocalTempId(String(row.animal_id))) {
      const resolved = await resolveAnimalIdForPayload({
        ...payload,
        animal_id: row.animal_id,
      });
      if (resolved) row.animal_id = resolved;
    }
    const { error } = await supabase.from("rfid_leituras").insert([row]);
    if (error) throw error;
    return {};
  },
  "pesagens.criar": async (payload) => insertPesagemIdempotent(payload),
  "pesagens.insert": async (payload) => insertPesagemIdempotent(payload),
  "lotes.criar": async (payload) => {
    const row = stripMeta(payload);
    const { data: existente } = await supabase
      .from("lotes")
      .select("id")
      .eq("fazenda_id", row.fazenda_id)
      .ilike("nome", String(row.nome ?? "").trim())
      .maybeSingle();
    if (existente?.id) return { skipped: true, resultId: existente.id };
    const { error } = await supabase.from("lotes").insert([row]);
    if (error) throw error;
    return {};
  },
  "lotes.atualizar": async (payload) => {
    const { error } = await supabase.from("lotes").update(payload.patch as Record<string, unknown>).eq("id", payload.id);
    if (error) throw error;
    return {};
  },
  "lotes.excluir": async (payload) => {
    const { error } = await supabase.from("lotes").delete().eq("id", payload.id);
    if (error) throw error;
    return {};
  },
  "vendas.criar": async (payload) => {
    const row = stripMeta(payload);
    const dup = await findVendaDuplicada(row);
    if (dup) return { skipped: true, resultId: dup };
    const { error } = await supabase.from("vendas").insert([row]);
    if (error) throw error;
    return {};
  },
  "custos.criar": async (payload) => {
    const row = stripMeta(payload);
    const dup = await findCustoDuplicado(row);
    if (dup) return { skipped: true, resultId: dup };
    const { error } = await supabase.from("custos").insert([row]);
    if (error) throw error;
    return {};
  },
  "voz.pesagem": async (payload) => {
    const animal = await acharAnimal(String(payload.fazenda_id), String(payload.brinco));
    if (!animal) throw new Error(`Animal "${payload.brinco}" não encontrado`);
    return insertPesagemIdempotent({
      fazenda_id: payload.fazenda_id,
      animal_id: animal.id,
      data: payload.data,
      peso: payload.peso_kg,
    });
  },
  "voz.vacina": async (payload) => {
    let animais: { id: string }[] = [];
    if (payload.brinco) {
      const a = await acharAnimal(String(payload.fazenda_id), String(payload.brinco));
      if (a) animais = [a];
    } else if (payload.lote_nome) {
      const { data: lote } = await supabase
        .from("lotes")
        .select("id")
        .eq("fazenda_id", payload.fazenda_id)
        .ilike("nome", `%${payload.lote_nome}%`)
        .maybeSingle();
      if (lote) {
        const { data: rows } = await supabase
          .from("animais")
          .select("id")
          .eq("fazenda_id", payload.fazenda_id)
          .eq("lote_id", lote.id);
        animais = rows ?? [];
      }
    }
    if (animais.length === 0) throw new Error("Animal/lote não encontrado");
    const { error } = await supabase.from("vacinas").insert(
      animais.map((a) => ({
        fazenda_id: payload.fazenda_id,
        animal_id: a.id,
        produto: payload.produto,
        dose: payload.dose ?? null,
        data: payload.data,
        carencia_dias: 0,
      })),
    );
    if (error) throw error;
    return {};
  },
  "voz.cobertura": async (payload) => {
    const matriz = await acharAnimal(String(payload.fazenda_id), String(payload.brinco_matriz));
    if (!matriz) throw new Error(`Matriz "${payload.brinco_matriz}" não encontrada`);
    const tipoDb =
      payload.tipo === "transferencia_embriao" ? "transferencia" : (payload.tipo ?? "monta_natural");
    const { error } = await supabase.from("coberturas").insert([
      {
        fazenda_id: payload.fazenda_id,
        matriz_id: matriz.id,
        tipo: tipoDb,
        touro_identificacao: payload.touro_identificacao ?? null,
        data: payload.data,
      },
    ]);
    if (error) throw error;
    return {};
  },
};

function stripMeta(payload: Record<string, unknown>): Record<string, unknown> {
  const {
    clientRequestId: _c,
    operationId: _o,
    _audit: _a,
    baseUpdatedAt: _b,
    baseVersion: _bv,
    _localTempId: _lt,
    _localAnimalId: _la,
    _brinco: _br,
    ...rest
  } = payload;
  const patch = rest.patch as Record<string, unknown> | undefined;
  if (patch && typeof patch === "object") {
    const { baseUpdatedAt: _pb, baseVersion: _pv, ...patchRest } = patch;
    return { ...rest, patch: patchRest };
  }
  return rest;
}

async function insertPesagemIdempotent(payload: Record<string, unknown>): Promise<HandlerResult> {
  const fazendaId = String(payload.fazenda_id ?? "");
  const resolvedAnimalId = await resolveAnimalIdForPayload(payload);
  if (!resolvedAnimalId) {
    throw new Error("RECONCILE_WAIT: animal ainda não sincronizado");
  }
  const animalId = resolvedAnimalId;
  const data = String(payload.data ?? new Date().toISOString().slice(0, 10));
  const peso = Number(payload.peso);
  const { data: existente } = await supabase
    .from("pesagens")
    .select("id")
    .eq("fazenda_id", fazendaId)
    .eq("animal_id", animalId)
    .eq("data", data)
    .eq("peso", peso)
    .maybeSingle();
  if (existente?.id) return { skipped: true, resultId: existente.id };
  const row = stripMeta(payload);
  const { error } = await supabase.from("pesagens").insert([row]);
  if (error) throw error;
  await atualizarPesoAtual(animalId, data, peso);
  return {};
}

async function findVendaDuplicada(row: Record<string, unknown>): Promise<string | null> {
  const { data } = await supabase
    .from("vendas")
    .select("id")
    .eq("fazenda_id", row.fazenda_id)
    .eq("data", row.data)
    .eq("comprador", row.comprador)
    .eq("valor_total", row.valor_total)
    .eq("qtd_cabecas", row.qtd_cabecas)
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

async function findCustoDuplicado(row: Record<string, unknown>): Promise<string | null> {
  const { data } = await supabase
    .from("custos")
    .select("id")
    .eq("fazenda_id", row.fazenda_id)
    .eq("data", row.data)
    .eq("descricao", row.descricao)
    .eq("valor", row.valor)
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

async function acharAnimal(fazendaId: string, brinco: string) {
  const limpo = String(brinco ?? "").trim();
  if (!limpo) return null;
  const variacoes = Array.from(new Set([limpo, limpo.padStart(4, "0"), limpo.replace(/^0+/, "")]));
  const { data } = await supabase
    .from("animais")
    .select("id")
    .eq("fazenda_id", fazendaId)
    .in("brinco", variacoes)
    .limit(1);
  return data?.[0] ?? null;
}

async function atualizarPesoAtual(
  animalId: string | null | undefined,
  data: string | null | undefined,
  peso: number | null | undefined,
) {
  if (!animalId || !peso) return;
  const { data: rows } = await supabase
    .from("pesagens")
    .select("data")
    .eq("animal_id", animalId)
    .order("data", { ascending: false })
    .limit(1);
  if (!rows?.[0]?.data || rows[0].data <= (data ?? "")) {
    await supabase.from("animais").update({ peso_atual: Number(peso) }).eq("id", animalId);
  }
}

/** Mutex serializável — evita flush simultâneo e retry storm. */
let flushMutex: Promise<FlushResult> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let abortRequested = false;
let autoSyncInstalled = false;
let lastFlushScheduledAt = 0;
const MIN_FLUSH_INTERVAL_MS = 800;

export function requestSyncAbort(): void {
  abortRequested = true;
}

export function isSyncRunning(): boolean {
  return flushMutex !== null || getSyncState().state === "FLUSHING" || getSyncState().state === "RECONCILING";
}

export async function getSyncDashboard() {
  return getQueueDashboard(flushMutex !== null);
}

function shouldProcessNow(item: PendingMutation): boolean {
  const status = deriveQueueStatus(item);
  if (status === "conflict" || status === "skipped") return false;
  if (status === "failed" && isStuckItem(item)) return false;
  const retries = item.tentativas ?? 0;
  if (retries > 0 && item.lastAttemptAt) {
    const wait = computeBackoffMs(retries);
    if (Date.now() - item.lastAttemptAt < wait) return false;
  }
  return true;
}

export async function flushPending(): Promise<FlushResult> {
  const empty: FlushResult = { enviadas: 0, falhas: 0, ignoradas: 0, conflitos: 0, travadas: 0 };

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await transitionSyncState("OFFLINE", "navigator_offline");
    return empty;
  }

  if (flushMutex) return flushMutex;

  if (!canStartFlush()) {
    await refreshSyncStateFromQueue("flush_blocked_by_state");
    return empty;
  }

  const flushAcquired = await transitionSyncState("FLUSHING", "flush_started");
  if (!flushAcquired) {
    if (flushMutex) return flushMutex;
    return empty;
  }

  const run = async (): Promise<FlushResult> => {
    setFlushActive(true);
    abortRequested = false;
    const started = Date.now();
    await runAllInvariants("pre_flush").catch(() => undefined);
    emitSyncEvent("sync_started", { queueSize: await db.pendingMutations.count() });

    let enviadas = 0;
    let falhas = 0;
    let ignoradas = 0;
    let conflitos = 0;
    let travadas = 0;

    try {
      await recoverIncompleteTransactions();
      await compactPendingOperations();

      const pesoViolation = await assertPesoCausality();
      if (pesoViolation && import.meta.env.DEV) {
        logger.warn("peso_causality_violation", { ...pesoViolation });
      }

      const pesoPending = await listPesoPendingMutations();
      if (pesoPending.length > 0) {
        emitPesoSyncStarted(pesoPending.length);
      }

      const itens = (await listPendingMutations()).filter(shouldProcessNow);
      await beginTransaction(collectOperationIds(itens));
      await advancePhase("APPLY_LOCAL");

      for (const item of itens) {
        if (abortRequested) break;

        if (isStuckItem(item)) {
          travadas++;
          continue;
        }

        await advancePhase("SEND_SERVER");
        await db.pendingMutations.update(item.id!, { status: "syncing" });

        const result = await tentarEnviar(item);

        if (result === "ok") {
          await db.pendingMutations.delete(item.id!);
          enviadas++;
        } else if (result === "ignored") {
          await db.pendingMutations.delete(item.id!);
          ignoradas++;
          enviadas++;
        } else if (result === "conflict") {
          conflitos++;
        } else {
          falhas++;
          if (isStuckItem({ ...item, tentativas: (item.tentativas ?? 0) + 1 })) {
            travadas++;
          }
        }
      }

      const remaining = await db.pendingMutations.toArray();
      travadas = remaining.filter((i) => isStuckItem(i)).length;

      await advancePhase("COMMIT");
      await processReconciliationQueue();

      // Segunda passagem: pesagens que aguardavam animal mapeado
      const retryItems = (await listPendingMutations()).filter(shouldProcessNow);
      for (const item of retryItems) {
        if (abortRequested) break;
        if (item.procedure !== "pesagens.criar" && item.procedure !== "pesagens.insert") continue;
        await db.pendingMutations.update(item.id!, { status: "syncing" });
        const result = await tentarEnviar(item);
        if (result === "ok" || result === "ignored") {
          await db.pendingMutations.delete(item.id!);
          enviadas++;
        } else if (result === "conflict") {
          conflitos++;
        } else if (result === "fail") {
          const row = await db.pendingMutations.get(item.id!);
          if (!String(row?.ultimoErro ?? "").includes("Aguardando")) {
            falhas++;
          }
        }
      }

      const flushResult: FlushResult = { enviadas, falhas, ignoradas, conflitos, travadas };
      await saveLastFlushResult(flushResult);
      await finalizeTransaction();

      emitSyncEvent("sync_completed", {
        ...flushResult,
        durationMs: Date.now() - started,
      });

      await scanAndQuarantineDeadLetters();
      if (pesoPending.length > 0) {
        emitPesoSyncCompleted(enviadas);
        void recordPesoMetric("pesoConvergenceTime", Date.now() - started);
      }
      await runAllInvariants("post_flush").catch(() => undefined);
      await recordFlushDuration(Date.now() - started);
      await setSyncMeta("lastFlushAt", Date.now());
      await refreshSyncStateFromQueue("flush_completed");
      return flushResult;
    } catch (err) {
      await rollbackRecoverable(String(err));
      await refreshSyncStateFromQueue("flush_failed");
      emitSyncEvent("sync_failed", { reason: String(err) });
      throw err;
    } finally {
      setFlushActive(false);
    }
  };

  flushMutex = run().finally(() => {
    flushMutex = null;
    setFlushActive(false);
    void refreshSyncStateFromQueue("flush_mutex_released");
  });

  return flushMutex;
}

export function scheduleFlush(): void {
  const now = Date.now();
  if (now - lastFlushScheduledAt < MIN_FLUSH_INTERVAL_MS) return;
  lastFlushScheduledAt = now;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void flushPending();
  }, FLUSH_DEBOUNCE_MS);
}

type SendResult = "ok" | "fail" | "ignored" | "conflict";

async function tentarEnviar(item: PendingMutation): Promise<SendResult> {
  const now = Date.now();
  const retryCount = item.tentativas ?? 0;

  await appendSyncHistory({
    operationId: item.operationId,
    clientRequestId: item.clientRequestId,
    procedure: item.procedure,
    fazendaId: item.fazendaId,
    status: "syncing",
    attemptedAt: now,
    retryCount,
    deviceId: item.deviceId,
  });

  if (await isOperationProcessed(item.operationId)) {
    await recordHistory(item, "skipped", now, retryCount);
    await markOperationProcessed(item.operationId, {
      clientRequestId: item.clientRequestId,
      procedure: item.procedure,
      fazendaId: item.fazendaId,
      resultMeta: { deduped: "already_processed_on_send" },
    });
    emitSyncEvent("replay_blocked", { operationId: item.operationId, procedure: item.procedure });
    return "ignored";
  }

  const dupPending = await db.pendingMutations
    .where("operationId")
    .equals(item.operationId)
    .toArray();
  const older = dupPending.filter((d) => d.id !== item.id && (d.criadoEm ?? 0) < item.criadoEm);
  if (older.length > 0) {
    await markOperationProcessed(item.operationId, {
      clientRequestId: item.clientRequestId,
      procedure: item.procedure,
      fazendaId: item.fazendaId,
      resultMeta: { deduped: "older_pending_exists" },
    });
    await recordHistory(item, "skipped", now, retryCount);
    return "ignored";
  }

  try {
    const payload = (item.payload ?? {}) as Record<string, unknown>;

    const stale = await detectStaleMutation(item.procedure, payload);
    if (stale.stale && stale.reason === "updated_at_mismatch") {
      const conflict = await detectSyncConflict(item.procedure, payload);
      if (conflict) {
        const auto = await attemptAutoResolveConflict(conflict, item.procedure, payload);
        if (auto.resolved) {
          await markOperationProcessed(item.operationId, {
            clientRequestId: item.clientRequestId,
            procedure: item.procedure,
            fazendaId: item.fazendaId,
            resultMeta: { autoMerged: true, score: auto.score },
          });
          await recordHistory(item, "synced", now, retryCount, auto.message);
          return "ok";
        }
        await db.pendingMutations.update(item.id!, {
          status: "conflict",
          ultimoErro: "Alteração precisa de revisão",
          lastAttemptAt: now,
        });
        await recordHistory(item, "conflict", now, retryCount, conflict.message);
        return "conflict";
      }
    }

    if (isPesoProcedure(item.procedure)) {
      const pesoConflict = await evaluatePesoConflict(payload);
      if (pesoConflict.action === "duplicate_blocked") {
        await markOperationProcessed(item.operationId, {
          clientRequestId: item.clientRequestId,
          procedure: item.procedure,
          fazendaId: item.fazendaId,
          resultMeta: { deduped: "peso_duplicate" },
        });
        await recordHistory(item, "skipped", now, retryCount);
        return "ignored";
      }
      if (pesoConflict.action === "manual_review") {
        await db.pendingMutations.update(item.id!, {
          status: "conflict",
          ultimoErro: pesoConflict.message,
          lastAttemptAt: now,
        });
        await recordHistory(item, "conflict", now, retryCount, pesoConflict.message);
        return "conflict";
      }
    }

    const conflict = await detectSyncConflict(item.procedure, payload);
    if (conflict) {
      const auto = await attemptAutoResolveConflict(conflict, item.procedure, payload);
      if (auto.resolved) {
        await markOperationProcessed(item.operationId, {
          clientRequestId: item.clientRequestId,
          procedure: item.procedure,
          fazendaId: item.fazendaId,
          resultMeta: { autoMerged: true, score: auto.score },
        });
        await recordHistory(item, "synced", now, retryCount, auto.message);
        return "ok";
      }
      await db.pendingMutations.update(item.id!, {
        status: "conflict",
        ultimoErro: "Alteração precisa de revisão",
        lastAttemptAt: now,
      });
      await recordHistory(item, "conflict", now, retryCount, conflict.message);
      return "conflict";
    }

    const supabaseHandler = SUPABASE_HANDLERS[item.procedure];
    let handlerResult: HandlerResult = {};

    if (supabaseHandler) {
      handlerResult = await supabaseHandler(payload);
    } else {
      const { trpc } = await import("./trpc");
      const [router, procedure] = item.procedure.split(".");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const target = (trpc as any)?.[router]?.[procedure];
      if (!target?.mutate) {
        throw new Error(`procedure inválida: ${item.procedure}`);
      }
      await target.mutate(stripMeta(payload));
    }

    await markOperationProcessed(item.operationId, {
      clientRequestId: item.clientRequestId,
      procedure: item.procedure,
      fazendaId: item.fazendaId,
      resultMeta: {
        skipped: handlerResult.skipped ?? false,
        resultId: handlerResult.resultId,
      },
    });

    await recordHistory(
      item,
      handlerResult.skipped ? "skipped" : "synced",
      now,
      retryCount,
    );

    return handlerResult.skipped ? "ignored" : "ok";
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const waitingReconcile = msg.includes("RECONCILE_WAIT");
    const nextRetries = waitingReconcile ? retryCount : retryCount + 1;
    const failed = !waitingReconcile && nextRetries >= MAX_AUTO_RETRIES;

    await db.pendingMutations.update(item.id!, {
      tentativas: nextRetries,
      ultimoErro: waitingReconcile ? "Aguardando animal sincronizar" : msg,
      lastAttemptAt: now,
      status: failed ? "failed" : "pending",
      syncedAt: undefined,
    });

    await recordHistory(item, "failed", now, nextRetries, msg);
    emitSyncEvent("sync_failed", {
      procedure: item.procedure,
      operationId: item.operationId,
      retryCount: nextRetries,
    });

    return "fail";
  }
}

async function recordHistory(
  item: PendingMutation,
  status: "synced" | "failed" | "conflict" | "skipped",
  attemptedAt: number,
  retryCount: number,
  error?: string,
) {
  await appendSyncHistory({
    operationId: item.operationId,
    clientRequestId: item.clientRequestId,
    procedure: item.procedure,
    fazendaId: item.fazendaId,
    status,
    attemptedAt,
    syncedAt: status === "synced" || status === "skipped" ? Date.now() : undefined,
    error,
    retryCount,
    deviceId: item.deviceId,
  });
}

export { retryQueueItem, retryAllFailed, clearFailedQueueItem, listPendingMutations };

export function setupAutoSync() {
  if (typeof window === "undefined" || autoSyncInstalled) return;
  autoSyncInstalled = true;

  installAppLifecycle();
}

export { recoverIncompleteTransactions };

export function teardownAutoSync(): void {
  autoSyncInstalled = false;
}
