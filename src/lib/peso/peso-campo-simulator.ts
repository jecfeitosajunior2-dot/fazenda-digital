import { db, enqueueMutation } from "@/lib/offline-db";
import { buildPesoCausalKey } from "@/lib/peso/peso-operation-model";
import { validatePesoEnqueue } from "@/lib/peso/peso-queue";
import { scheduleFlush } from "@/lib/sync";
import { transitionSyncState } from "@/lib/sync-state-machine";

export type CampoSessionReport = {
  pesagensEnqueued: number;
  visibilityEvents: number;
  reconnects: number;
  errors: string[];
};

/** Simula sessão prolongada em campo (somente DEV). */
export async function simulateCampoSession(opts?: {
  fazendaId?: string;
  animalId?: string;
  brinco?: string;
  count?: number;
}): Promise<CampoSessionReport> {
  const fazendaId = opts?.fazendaId ?? "campo-sim-fazenda";
  const animalId = opts?.animalId ?? "local-animal-campo-1";
  const brinco = opts?.brinco ?? "9999";
  const count = opts?.count ?? 50;
  const errors: string[] = [];
  let pesagensEnqueued = 0;
  let visibilityEvents = 0;
  let reconnects = 0;

  await transitionSyncState("OFFLINE", "campo_sim_offline");

  for (let i = 0; i < count; i++) {
    const data = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    const peso = 350 + i * 0.5;
    const payload = {
      fazenda_id: fazendaId,
      animal_id: animalId,
      _brinco: brinco,
      data,
      peso,
      _causalKey: buildPesoCausalKey({ animalId, data, peso, enqueuedAt: Date.now() }),
    };
    const valid = await validatePesoEnqueue(payload, "pesagens.criar");
    if (!valid.ok) {
      errors.push(valid.reason);
      continue;
    }
    await enqueueMutation("pesagens.criar", payload, {
      fazendaId,
      operationId: `campo-sim-${i}-${Date.now()}`,
    });
    pesagensEnqueued++;
  }

  for (let i = 0; i < 15; i++) {
    document.dispatchEvent(new Event("visibilitychange"));
    visibilityEvents++;
  }

  await transitionSyncState("PENDING", "campo_sim_reconnect");
  reconnects++;
  scheduleFlush();

  return { pesagensEnqueued, visibilityEvents, reconnects, errors };
}

export async function auditPesoQueuePressure(sampleSize = 100): Promise<{
  enqueueMs: number;
  listMs: number;
  count: number;
}> {
  const t0 = performance.now();
  for (let i = 0; i < sampleSize; i++) {
    await db.pendingMutations.add({
      operationId: `perf-peso-${i}`,
      idempotencyKey: `perf-${i}`,
      clientRequestId: `perf-${i}`,
      procedure: "pesagens.criar",
      payload: { fazenda_id: "f1", animal_id: "a1", data: "2026-05-19", peso: 400 + i },
      fazendaId: "f1",
      criadoEm: Date.now() + i,
      tentativas: 0,
      status: "pending",
    });
  }
  const enqueueMs = performance.now() - t0;
  const t1 = performance.now();
  const count = await db.pendingMutations.where("procedure").equals("pesagens.criar").count();
  const listMs = performance.now() - t1;
  return { enqueueMs, listMs, count };
}
