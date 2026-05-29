import {
  getPendingIntegritySummary,
  getLastFlushMeta,
  getSyncMeta,
  listPendingMutations,
} from "@/lib/offline-db";
import { getAutoMergeCount } from "@/lib/conflict-resolution";
import { isSyncRunning } from "@/lib/sync";

export type SyncConfidenceTone = "ok" | "pending" | "syncing" | "review" | "offline" | "recovered";

export type SyncConfidence = {
  tone: SyncConfidenceTone;
  headline: string;
  detail: string;
  lastSyncLabel: string;
  offlineDurationLabel?: string;
  counts: {
    pending: number;
    failed: number;
    conflict: number;
    travadas: number;
    autoMerged: number;
  };
  recoveryApplied?: boolean;
};

const OFFLINE_SINCE_KEY = "offlineSinceAt";
const RECOVERY_FLASH_KEY = "lastRecoveryFlashAt";

function formatLastSync(at: number | null): string {
  if (!at) return "ainda não sincronizou neste dispositivo";
  return new Date(at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatOfflineDuration(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "menos de 1 minuto";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h}h ${min % 60}min`;
}

/** Mensagens amigáveis para operação em campo (sem jargão técnico). */
export async function getSyncConfidence(): Promise<SyncConfidence> {
  const online = typeof navigator !== "undefined" ? navigator.onLine : true;
  const summary = await getPendingIntegritySummary();
  const last = await getLastFlushMeta();
  const syncing = isSyncRunning();
  const autoMerged = await getAutoMergeCount();
  const recoveryFlash = await getSyncMeta<number>(RECOVERY_FLASH_KEY);
  const recoveryApplied = recoveryFlash != null && Date.now() - recoveryFlash < 30_000;

  const counts = {
    pending: summary.pending,
    failed: summary.failed,
    conflict: summary.conflict,
    travadas: summary.travadas,
    autoMerged,
  };

  const lastSyncLabel = formatLastSync(last?.at ?? null);

  if (!online) {
    let offlineSince = await getSyncMeta<number>(OFFLINE_SINCE_KEY);
    if (!offlineSince) {
      offlineSince = Date.now();
      const { setSyncMeta } = await import("@/lib/offline-db");
      await setSyncMeta(OFFLINE_SINCE_KEY, offlineSince);
    }
    const offlineDurationLabel = formatOfflineDuration(Date.now() - offlineSince);
    const pending = await listPendingMutations();
    const waiting = pending.length;
    return {
      tone: "offline",
      headline: "Modo sem internet",
      detail:
        waiting > 0
          ? `Dados protegidos localmente · ${waiting} item(ns) aguardando · offline há ${offlineDurationLabel}.`
          : `Dados protegidos localmente · offline há ${offlineDurationLabel}. Última sync: ${lastSyncLabel}.`,
      lastSyncLabel,
      offlineDurationLabel,
      counts,
    };
  }

  const { setSyncMeta } = await import("@/lib/offline-db");
  await setSyncMeta(OFFLINE_SINCE_KEY, null);

  if (recoveryApplied) {
    return {
      tone: "recovered",
      headline: "Sincronização retomada",
      detail: `Seus dados estão protegidos. Última sincronização: ${lastSyncLabel}.`,
      lastSyncLabel,
      counts,
      recoveryApplied: true,
    };
  }

  if (syncing) {
    return {
      tone: "syncing",
      headline: "Sincronizando agora",
      detail: `Última sincronização: ${lastSyncLabel}.`,
      lastSyncLabel,
      counts,
    };
  }

  if (counts.conflict > 0) {
    return {
      tone: "review",
      headline:
        counts.conflict === 1
          ? "1 alteração precisa de revisão"
          : `${counts.conflict} alterações precisam de revisão`,
      detail: `Última sincronização: ${lastSyncLabel}. Toque para comparar.`,
      lastSyncLabel,
      counts,
    };
  }

  if (autoMerged > 0 && counts.pending === 0 && counts.failed === 0) {
    return {
      tone: "ok",
      headline: "Todos os dados sincronizados",
      detail: `${autoMerged} atualização(ões) conciliada(s) automaticamente. Última sync: ${lastSyncLabel}.`,
      lastSyncLabel,
      counts,
    };
  }

  if (counts.travadas > 0 || counts.failed > 0) {
    const n = counts.travadas + counts.failed;
    return {
      tone: "review",
      headline: n === 1 ? "1 item precisa de atenção" : `${n} itens precisam de atenção`,
      detail: `Última sincronização: ${lastSyncLabel}. Você pode reenviar quando quiser.`,
      lastSyncLabel,
      counts,
    };
  }

  if (counts.pending > 0) {
    return {
      tone: "pending",
      headline:
        counts.pending === 1 ? "1 item aguardando envio" : `${counts.pending} itens aguardando envio`,
      detail: `Última sincronização: ${lastSyncLabel}.`,
      lastSyncLabel,
      counts,
    };
  }

  return {
    tone: "ok",
    headline: "Todos os dados sincronizados",
    detail: `Última sincronização: ${lastSyncLabel}.`,
    lastSyncLabel,
    counts,
  };
}

/** Marca flash de recovery para UX (chamar após transaction_recovered). */
export async function flashRecoveryApplied(): Promise<void> {
  const { setSyncMeta } = await import("@/lib/offline-db");
  await setSyncMeta(RECOVERY_FLASH_KEY, Date.now());
}
