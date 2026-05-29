import { db } from "@/lib/offline-db";
import { emitSyncEvent } from "@/lib/sync-observability";
import { runAllInvariants } from "@/lib/sync-invariants";
import type { PendingMutation } from "@/lib/offline-db";

/** Procedimentos que NUNCA devem ser compactados (eventos críticos). */
const NON_COMPACT = new Set([
  "pesagens.criar",
  "pesagens.insert",
  "animais.criar",
  "animais.excluir",
  "voz.pesagem",
  "voz.vacina",
  "voz.cobertura",
  "rfid_leituras.insert",
]);

const COMPACTABLE_UPDATE = new Set([
  "animais.atualizar",
  "lotes.atualizar",
  "vendas.atualizar",
  "custos.atualizar",
]);

function entityKey(item: PendingMutation): string | null {
  const p = item.payload as Record<string, unknown> | undefined;
  if (!p?.id) return null;
  return `${item.procedure}::${String(p.id)}`;
}

/**
 * Compacta updates redundantes na fila (ex.: 10 edits no mesmo animal → 1).
 * Não compacta pesagens, sanitário ou criações/exclusões.
 */
export async function compactPendingOperations(): Promise<{
  removed: number;
  kept: number;
}> {
  const itens = await db.pendingMutations.orderBy("criadoEm").toArray();
  const groups = new Map<string, PendingMutation[]>();

  for (const item of itens) {
    if (NON_COMPACT.has(item.procedure)) continue;
    if (!COMPACTABLE_UPDATE.has(item.procedure)) continue;
    const key = entityKey(item);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }

  let removed = 0;

  for (const [, group] of groups) {
    if (group.length <= 1) continue;
    group.sort((a, b) => a.criadoEm - b.criadoEm);
    const winner = group[group.length - 1];
    const mergedPatch = mergePatches(group);

    if (winner.id != null && mergedPatch) {
      const payload = (winner.payload ?? {}) as Record<string, unknown>;
      const patch = (payload.patch ?? {}) as Record<string, unknown>;
      await db.pendingMutations.update(winner.id, {
        payload: {
          ...payload,
          patch: { ...patch, ...mergedPatch },
          baseUpdatedAt: group[0].baseUpdatedAt ?? payload.baseUpdatedAt,
          baseVersion: group[0].baseVersion ?? payload.baseVersion,
        },
        baseUpdatedAt: group[0].baseUpdatedAt ?? winner.baseUpdatedAt,
        baseVersion: group[0].baseVersion ?? winner.baseVersion,
      });
    }

    for (let i = 0; i < group.length - 1; i++) {
      const doomed = group[i];
      if (doomed.id != null) {
        await db.pendingMutations.delete(doomed.id);
        removed++;
        emitSyncEvent("redundant_mutation_removed", {
          procedure: doomed.procedure,
          operationId: doomed.operationId,
        });
      }
    }
  }

  if (removed > 0) {
    emitSyncEvent("queue_compacted", { queueSize: removed });
    emitSyncEvent("replay_saved", { queueSize: removed });
  }

  await runAllInvariants("compaction").catch(() => undefined);

  return { removed, kept: itens.length - removed };
}

function mergePatches(group: PendingMutation[]): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const item of group) {
    const p = item.payload as Record<string, unknown> | undefined;
    const patch = p?.patch;
    if (patch && typeof patch === "object" && !Array.isArray(patch)) {
      Object.assign(out, patch);
    }
  }
  delete out.baseUpdatedAt;
  return Object.keys(out).length ? out : null;
}
