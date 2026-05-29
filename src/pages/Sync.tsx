import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  RefreshCw,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  UploadCloud,
  RotateCcw,
  History,
  Clock,
} from "lucide-react";
import {
  clearFailedQueueItem,
  db,
  getPendingIntegritySummary,
  listSyncHistory,
  retryAllFailed,
  retryQueueItem,
  type PendingIntegritySummary,
  type PendingMutation,
} from "@/lib/offline-db";
import { flushPending, getSyncDashboard, scheduleFlush } from "@/lib/sync";
import {
  countDeadLetters,
  listDeadLetters,
  restoreDeadLetter,
  type DeadLetterRecord,
} from "@/lib/dead-letter-queue";
import type { QueueDashboard, SyncHistoryEntry } from "@/lib/sync-types";
import { deriveQueueStatus, type FlushResult } from "@/lib/sync-types";
import { backfillFromLocal } from "@/lib/cloud-store";
import { readFazendaLocalData } from "@/lib/local-store";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import BottomNav from "@/components/BottomNav";

function statusLabel(status: ReturnType<typeof deriveQueueStatus>): string {
  switch (status) {
    case "pending":
      return "Pendente";
    case "syncing":
      return "Sincronizando";
    case "failed":
      return "Falhou";
    case "conflict":
      return "Conflito";
    default:
      return status;
  }
}

function statusClass(status: ReturnType<typeof deriveQueueStatus>): string {
  switch (status) {
    case "pending":
      return "bg-slate-100 text-slate-700";
    case "syncing":
      return "bg-blue-100 text-blue-800";
    case "failed":
      return "bg-red-100 text-red-800";
    case "conflict":
      return "bg-amber-100 text-amber-900";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

function QueueItemCard({
  it,
  onRetry,
  onClear,
}: {
  it: PendingMutation;
  onRetry: (id: number) => void;
  onClear: (id: number) => void;
}) {
  const st = deriveQueueStatus(it);
  return (
    <li className="bg-white rounded-xl p-3 ring-1 ring-black/5">
      <QueueItemCardInner it={it} st={st} onRetry={onRetry} onClear={onClear} />
    </li>
  );
}

function QueueItemCardInner({
  it,
  st,
  onRetry,
  onClear,
}: {
  it: PendingMutation;
  st: ReturnType<typeof deriveQueueStatus>;
  onRetry: (id: number) => void;
  onClear: (id: number) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[12px] font-extrabold text-[#1B4332] font-mono">{it.procedure}</span>
          <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${statusClass(st)}`}>
            {statusLabel(st)}
          </span>
          {(it.tentativas ?? 0) > 0 && (
            <span className="text-[10px] text-[#6B7280]">{it.tentativas} tentativa(s)</span>
          )}
        </div>
        <p className="text-[10.5px] text-[#6B7280] mt-0.5">
          Criado offline: {new Date(it.createdOfflineAt ?? it.criadoEm).toLocaleString("pt-BR")}
        </p>
        {it.lastAttemptAt && (
          <p className="text-[10.5px] text-[#6B7280]">
            Última tentativa: {new Date(it.lastAttemptAt).toLocaleString("pt-BR")}
          </p>
        )}
        {it.ultimoErro && (
          <p className="text-[11px] text-red-700 mt-1 flex items-start gap-1">
            <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
            {it.ultimoErro}
          </p>
        )}
        <details className="mt-1.5">
          <summary className="text-[10.5px] text-[#6B7280] cursor-pointer">ver payload</summary>
          <pre className="text-[10px] bg-[#F9FAFB] rounded p-2 mt-1 overflow-auto max-h-32">
            {JSON.stringify(it.payload, null, 2)}
          </pre>
        </details>
      </div>
      <div className="flex flex-col gap-2 shrink-0">
        {(st === "failed" || st === "conflict" || st === "pending") && it.id != null && (
          <button
            type="button"
            onClick={() => onRetry(it.id!)}
            className="w-9 h-9 rounded-lg bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center"
            title="Reenviar"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onClear(it.id!)}
          className="w-9 h-9 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center"
          title="Limpar da fila"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default function SyncPage() {
  const [itens, setItens] = useState<PendingMutation[]>([]);
  const [historico, setHistorico] = useState<SyncHistoryEntry[]>([]);
  const [dashboard, setDashboard] = useState<QueueDashboard | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [recuperando, setRecuperando] = useState(false);
  const [resultado, setResultado] = useState<FlushResult | null>(null);
  const [integridade, setIntegridade] = useState<PendingIntegritySummary>({
    total: 0,
    comFalha: 0,
    criticos: 0,
    oldestPendingAt: null,
    failed: 0,
    conflict: 0,
    travadas: 0,
    pending: 0,
  });
  const [online, setOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [showHistory, setShowHistory] = useState(false);
  const [deadLetters, setDeadLetters] = useState<DeadLetterRecord[]>([]);
  const [deadLetterCount, setDeadLetterCount] = useState(0);
  const { data: fazenda } = useFazendaAtual();
  const queryClient = useQueryClient();

  const [localCount, setLocalCount] = useState({
    animais: 0,
    pesagens: 0,
    lotes: 0,
    vendas: 0,
    custos: 0,
  });

  const carregar = useCallback(async () => {
    const lista = await db.pendingMutations.toArray();
    setItens(lista.sort((a, b) => a.criadoEm - b.criadoEm));
    setIntegridade(await getPendingIntegritySummary());
    setDashboard(await getSyncDashboard(enviando));
    setHistorico(await listSyncHistory(30));
    setDeadLetters(await listDeadLetters());
    setDeadLetterCount(await countDeadLetters());
  }, [enviando]);

  useEffect(() => {
    const d = readFazendaLocalData();
    setLocalCount({
      animais: d.animais.length,
      pesagens: d.pesagens.length,
      lotes: d.lotes.length,
      vendas: d.vendas.length,
      custos: d.custos.length,
    });
  }, []);

  useEffect(() => {
    void carregar();
    const onOn = () => setOnline(true);
    const onOff = () => setOnline(false);
    window.addEventListener("online", onOn);
    window.addEventListener("offline", onOff);
    const timer = window.setInterval(() => void carregar(), 12000);
    return () => {
      window.removeEventListener("online", onOn);
      window.removeEventListener("offline", onOff);
      window.clearInterval(timer);
    };
  }, [carregar]);

  async function recuperarLocal() {
    if (!fazenda?.id) {
      toast({ title: "Selecione uma fazenda primeiro", variant: "destructive" });
      return;
    }
    setRecuperando(true);
    try {
      const n = await backfillFromLocal(fazenda.id);
      if (n === 0) {
        toast({ title: "Nada a recuperar", description: "Não há lançamentos antigos neste navegador." });
      }
      queryClient.invalidateQueries({ queryKey: ["cloud-store"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (err) {
      toast({
        title: "Falha ao recuperar",
        description: err instanceof Error ? err.message : String(err),
        variant: "destructive",
      });
    } finally {
      setRecuperando(false);
    }
  }

  async function forcar() {
    setEnviando(true);
    setResultado(null);
    try {
      const r = await flushPending();
      setResultado(r);
      await carregar();
      queryClient.invalidateQueries({ queryKey: ["cloud-store"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } finally {
      setEnviando(false);
    }
  }

  async function reenviarUm(id: number) {
    await retryQueueItem(id);
    scheduleFlush();
    await carregar();
    toast({ title: "Reenvio agendado" });
  }

  async function reenviarTodos() {
    const n = await retryAllFailed();
    if (n === 0) {
      toast({ title: "Nada para reenviar" });
      return;
    }
    scheduleFlush();
    await carregar();
    toast({ title: `${n} item(ns) na fila de reenvio` });
  }

  async function descartar(id: number) {
    if (!confirm("Descartar este item da fila? Os dados locais podem ficar dessincronizados.")) return;
    await clearFailedQueueItem(id);
    await carregar();
  }

  const lastSyncLabel = dashboard?.lastSyncAt
    ? new Date(dashboard.lastSyncAt).toLocaleString("pt-BR")
    : "Nunca";

  const stats = [
    { label: "Pendentes", value: integridade.pending, tone: "text-[#1B4332]" },
    { label: "Falhas", value: integridade.failed, tone: "text-red-700" },
    { label: "Conflitos", value: integridade.conflict, tone: "text-amber-800" },
    { label: "Travados", value: integridade.travadas, tone: "text-[#92400E]" },
  ];

  const localTotal =
    localCount.animais + localCount.pesagens + localCount.lotes + localCount.vendas + localCount.custos;

  return (
    <main className="min-h-screen bg-[#F2F2F2] pb-28 text-[#1A1A1A]">
      <header className="bg-[#1B4332] text-white px-5 py-5 rounded-b-[8px]">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <Link to="/" className="w-9 h-9 rounded-lg bg-white/10 ring-1 ring-white/15 flex items-center justify-center">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-extrabold leading-tight">Central de Sincronização</h1>
            <p className="text-[12px] text-white/75">Fila offline, falhas e histórico operacional.</p>
          </div>
          <span
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
              online ? "bg-emerald-400/20 text-emerald-200" : "bg-red-400/20 text-red-200"
            }`}
          >
            {online ? <CheckCircle2 className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
            {online ? "Online" : "Offline"}
          </span>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 space-y-4">
        <section className="bg-white rounded-2xl p-4 ring-1 ring-black/5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          {stats.map((s) => (
            <div key={s.label}>
              <p className="text-[10px] uppercase font-bold text-[#6B7280]">{s.label}</p>
              <p className={`text-2xl font-extrabold tabular-nums ${s.tone}`}>{s.value}</p>
            </div>
          ))}
        </section>

        <section className="bg-white rounded-2xl p-4 sm:p-5 ring-1 ring-black/5">
          <SyncActionsPanel
            enviando={enviando}
            online={online}
            itens={itens}
            forcar={forcar}
            reenviarTodos={reenviarTodos}
            lastSyncLabel={lastSyncLabel}
            dashboard={dashboard}
            resultado={resultado}
          />
        </section>

        {(integridade.conflict > 0 || deadLetterCount > 0) && (
          <p className="text-[12px] text-amber-900 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            {deadLetterCount > 0
              ? "Alguns itens precisam de revisão antes de voltar à fila. Seus dados estão protegidos neste dispositivo."
              : "Alteração precisa de revisão: outro dispositivo atualizou o mesmo registro. Abra os detalhes antes de reenviar."}
          </p>
        )}

        {deadLetterCount > 0 && (
          <section className="bg-white rounded-2xl p-4 ring-1 ring-black/5 space-y-2">
            <h2 className="text-[13px] font-bold text-[#1B4332]">
              Itens em revisão ({deadLetterCount})
            </h2>
            <ul className="space-y-2">
              {deadLetters.map((dl) => (
                <li key={dl.id} className="text-[11px] border border-amber-100 rounded-lg p-2">
                  <p className="font-mono font-bold">{dl.procedure}</p>
                  <p className="text-[#6B7280]">{dl.reason}</p>
                  {dl.id != null && (
                    <button
                      type="button"
                      className="mt-2 text-[11px] font-bold text-[#1B4332] underline"
                      onClick={async () => {
                        await restoreDeadLetter(dl.id!);
                        scheduleFlush();
                        await carregar();
                        toast({ title: "Item restaurado para a fila" });
                      }}
                    >
                      Restaurar para reenvio
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="bg-white rounded-2xl p-3 ring-1 ring-black/5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="w-full flex items-center justify-between text-[13px] font-bold text-[#1B4332] px-2 py-1"
          >
            <span className="flex items-center gap-2">
              <History className="w-4 h-4" />
              Histórico recente
            </span>
            <span className="text-[#6B7280]">{showHistory ? "Ocultar" : "Ver"}</span>
          </button>
          {showHistory && historico.length > 0 && (
            <ul className="mt-2 space-y-1 max-h-48 overflow-auto px-2">
              {historico.map((h) => (
                <li key={h.id} className="text-[11px] text-[#6B7280] flex justify-between gap-2">
                  <span className="font-mono truncate">{h.procedure}</span>
                  <span>{statusLabel(h.status as ReturnType<typeof deriveQueueStatus>)}</span>
                  <span className="shrink-0">{new Date(h.attemptedAt).toLocaleTimeString("pt-BR")}</span>
                </li>
              ))}
            </ul>
          )}
          {showHistory && historico.length === 0 && (
            <p className="text-[11px] text-[#6B7280] px-2 py-2">Sem histórico ainda.</p>
          )}
        </section>

        {itens.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center ring-1 ring-black/5">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500 mb-2" />
            <p className="font-bold text-[#1B4332]">Fila vazia</p>
            <p className="text-[12.5px] text-[#6B7280] mt-1">Não há lançamentos pendentes neste dispositivo.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {itens.map((it) => (
              <QueueItemCard key={it.id} it={it} onRetry={reenviarUm} onClear={descartar} />
            ))}
          </ul>
        )}

        <section className="bg-white rounded-2xl p-4 sm:p-5 ring-1 ring-black/5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
              <UploadCloud className="w-5 h-5" />
            </div>
            <RecoverSectionBody
              recuperarLocal={recuperarLocal}
              recuperando={recuperando}
              localCount={localCount}
              fazenda={fazenda}
              online={online}
              localTotal={localTotal}
            />
          </div>
        </section>
      </div>

      <BottomNav />
    </main>
  );
}

function SyncActionsPanel({
  enviando,
  online,
  itens,
  forcar,
  reenviarTodos,
  lastSyncLabel,
  dashboard,
  resultado,
}: {
  enviando: boolean;
  online: boolean;
  itens: PendingMutation[];
  forcar: () => void;
  reenviarTodos: () => void;
  lastSyncLabel: string;
  dashboard: QueueDashboard | null;
  resultado: FlushResult | null;
}) {
  return (
    <>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] font-bold text-[#6B7280]">Status</p>
          <p className="text-[14px] font-extrabold text-[#1B4332]">
            {enviando ? "Sincronizando…" : dashboard?.isFlushRunning ? "Em andamento" : "Pronto"}
          </p>
          <p className="text-[11px] text-[#6B7280] mt-1 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            Última sync: {lastSyncLabel}
          </p>
          {dashboard && dashboard.syncedRecent > 0 && (
            <p className="text-[11px] text-emerald-700 mt-0.5">
              {dashboard.syncedRecent} envio(s) nas últimas 24h
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={forcar}
            disabled={enviando || !online || itens.length === 0}
            className="inline-flex items-center gap-2 bg-[#1B4332] text-white px-4 py-2.5 rounded-xl font-bold text-[13px] disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${enviando ? "animate-spin" : ""}`} />
            {enviando ? "Sincronizando…" : "Sincronizar agora"}
          </button>
          <button
            type="button"
            onClick={reenviarTodos}
            disabled={!online || itens.length === 0}
            className="inline-flex items-center gap-2 bg-white text-[#1B4332] px-4 py-2 rounded-xl font-bold text-[12px] ring-1 ring-black/10 disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            Reenviar falhas
          </button>
        </div>
      </div>
      {resultado && (
        <p className="text-[12.5px] mt-3 text-[#1B4332]">
          Enviadas: <strong>{resultado.enviadas}</strong> · Falhas: <strong>{resultado.falhas}</strong>
          {resultado.ignoradas > 0 && <> · Ignoradas: <strong>{resultado.ignoradas}</strong></>}
          {resultado.conflitos > 0 && <> · Conflitos: <strong>{resultado.conflitos}</strong></>}
          {resultado.travadas > 0 && <> · Travados: <strong>{resultado.travadas}</strong></>}
        </p>
      )}
      {!online && (
        <p className="text-[12px] mt-3 text-[#92400E] bg-[#FEF3C7] px-3 py-2 rounded-lg">
          Você está offline. Os dados locais permanecem disponíveis; a sincronização retoma ao conectar.
        </p>
      )}
    </>
  );
}

function RecoverSectionBody({
  recuperarLocal,
  recuperando,
  localCount,
  fazenda,
  online,
  localTotal,
}: {
  recuperarLocal: () => void;
  recuperando: boolean;
  localCount: { animais: number; vendas: number; custos: number };
  fazenda: { nome: string } | null | undefined;
  online: boolean;
  localTotal: number;
}) {
  return (
    <div className="flex-1 min-w-0">
      <p className="font-extrabold text-[#1B4332] text-[14px]">Recuperar lançamentos deste navegador</p>
      <p className="text-[12px] text-[#6B7280] mt-0.5">
        Dados antigos no localStorage podem ser enviados para a fazenda atual (sem apagar o servidor).
      </p>
      <p className="text-[12px] mt-2 text-[#1B4332]">
        Encontrados: <strong>{localCount.animais}</strong> animal(is) · <strong>{localCount.vendas}</strong> venda(s) ·{" "}
        <strong>{localCount.custos}</strong> custo(s)
      </p>
      <button
        type="button"
        onClick={recuperarLocal}
        disabled={recuperando || !online || localTotal === 0}
        className="mt-3 inline-flex items-center gap-2 bg-[#C9A227] text-[#1A1A1A] px-4 py-2 rounded-xl font-bold text-[12.5px] disabled:opacity-50"
      >
        <UploadCloud className={`w-4 h-4 ${recuperando ? "animate-pulse" : ""}`} />
        {recuperando ? "Enviando…" : "Recuperar agora"}
      </button>
      {fazenda && (
        <p className="text-[10.5px] text-[#6B7280] mt-2">
          Destino: <strong>{fazenda.nome}</strong>
        </p>
      )}
    </div>
  );
}
