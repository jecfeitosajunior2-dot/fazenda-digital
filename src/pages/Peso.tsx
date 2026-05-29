import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Scale, CloudUpload, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { useFazendaLocalData, formatDateBR } from "@/lib/local-store";
import { notifyPersistOutcome } from "@/lib/persist-toast";
import { getPesoOperationalHealth } from "@/lib/peso/peso-metrics";
import { listPesoPendingMutations } from "@/lib/peso/peso-queue";
import { derivePesoOperationalState } from "@/lib/peso/peso-operation-model";
import { getServerIdForLocal } from "@/lib/local-entity-mappings";
import { isLocalTempId } from "@/lib/idempotency";
import { scheduleFlush } from "@/lib/sync";

export default function Peso() {
  const { data, addPesagem } = useFazendaLocalData();
  const [brinco, setBrinco] = useState("");
  const [peso, setPeso] = useState("");
  const [dataPes, setDataPes] = useState(new Date().toISOString().slice(0, 10));
  const [obs, setObs] = useState("");
  const [health, setHealth] = useState<Awaited<ReturnType<typeof getPesoOperationalHealth>> | null>(null);
  const [pendingPeso, setPendingPeso] = useState(0);

  useEffect(() => {
    const refresh = () => {
      void getPesoOperationalHealth().then(setHealth);
      void listPesoPendingMutations().then((l) => setPendingPeso(l.length));
    };
    refresh();
    const id = window.setInterval(refresh, 8000);
    return () => window.clearInterval(id);
  }, [data.pesagens.length]);

  const animaisAtivos = useMemo(
    () => data.animais.filter((a) => a.status !== "vendido"),
    [data.animais],
  );

  const pesagensView = useMemo(() => {
    return data.pesagens
      .map((p) => {
        const animal = data.animais.find((a) => a.id === p.animal_id);
        return {
          ...p,
          brinco: animal?.brinco ?? "?",
          syncStatus: p.syncStatus ?? animal?.syncStatus ?? "synced",
        };
      })
      .sort((a, b) => (a.data < b.data ? 1 : -1));
  }, [data.pesagens, data.animais]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const animal = animaisAtivos.find(
      (a) => a.brinco === brinco.trim() || a.brinco === brinco.trim().padStart(4, "0"),
    );
    if (!animal) {
      notifyPersistOutcome({ status: "failed", message: "Animal não encontrado no rebanho." });
      return;
    }
    const pesoNum = Number(peso);
    if (!Number.isFinite(pesoNum) || pesoNum <= 0) {
      notifyPersistOutcome({ status: "failed", message: "Informe um peso válido." });
      return;
    }

    const outcome = await addPesagem({
      animal_id: animal.id,
      data: dataPes,
      peso: pesoNum,
      observacao: obs.trim() || null,
    });

    notifyPersistOutcome(outcome, {
      persistedTitle: "Pesagem registrada",
      queuedTitle: "Pesagem guardada — será enviada ao reconectar",
    });

    if (outcome.status === "persisted" || outcome.status === "queued") {
      setPeso("");
      setObs("");
      if (outcome.status === "queued") scheduleFlush();
    }
  }

  return (
    <main className="min-h-screen bg-[#F2F2F2] pb-28">
      <header className="bg-[#1B4332] text-white px-5 py-5 rounded-b-[8px]">
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <Link to="/menu" className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-extrabold flex items-center gap-2">
              <Scale className="w-5 h-5" />
              Pesagens & GMD
            </h1>
            <p className="text-[12px] text-white/75">
              Operação real · saúde {health?.healthScore ?? "—"}/100
              {pendingPeso > 0 ? ` · ${pendingPeso} na fila` : ""}
            </p>
          </div>
        </div>
      </header>

      <PageBody
        brinco={brinco}
        setBrinco={setBrinco}
        dataPes={dataPes}
        setDataPes={setDataPes}
        peso={peso}
        setPeso={setPeso}
        obs={obs}
        setObs={setObs}
        animaisAtivos={animaisAtivos}
        handleSubmit={handleSubmit}
        pendingPeso={pendingPeso}
        pesagensView={pesagensView}
      />

      <BottomNav />
    </main>
  );
}

function PageBody(props: {
  brinco: string;
  setBrinco: (v: string) => void;
  dataPes: string;
  setDataPes: (v: string) => void;
  peso: string;
  setPeso: (v: string) => void;
  obs: string;
  setObs: (v: string) => void;
  animaisAtivos: { id: string; brinco: string }[];
  handleSubmit: (e: FormEvent) => void;
  pendingPeso: number;
  pesagensView: Array<{
    id: string;
    brinco: string;
    data: string;
    peso: number;
    observacao?: string | null;
    syncStatus?: string;
    animal_id: string;
  }>;
}) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-5 space-y-4">
      <section className="bg-white rounded-2xl p-4 ring-1 ring-black/5">
        <h2 className="text-sm font-bold text-[#1B4332] mb-3">Nova pesagem</h2>
        <form onSubmit={props.handleSubmit} className="space-y-3">
          <label className="block text-xs font-semibold text-[#6B7280]">
            Brinco
            <input
              list="brincos-peso"
              value={props.brinco}
              onChange={(e) => props.setBrinco(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
              placeholder="Ex: 0123"
              required
            />
            <datalist id="brincos-peso">
              {props.animaisAtivos.map((a) => (
                <option key={a.id} value={a.brinco} />
              ))}
            </datalist>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-[#6B7280]">
              Data
              <input
                type="date"
                value={props.dataPes}
                onChange={(e) => props.setDataPes(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                required
              />
            </label>
            <label className="block text-xs font-semibold text-[#6B7280]">
              Peso (kg)
              <input
                type="number"
                step="0.1"
                min="1"
                value={props.peso}
                onChange={(e) => props.setPeso(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                required
              />
            </label>
          </div>
          <label className="block text-xs font-semibold text-[#6B7280]">
            Observação
            <input
              value={props.obs}
              onChange={(e) => props.setObs(e.target.value)}
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#1B4332] text-white font-bold text-sm flex items-center justify-center gap-2"
          >
            <Scale className="w-4 h-4" />
            Registrar pesagem
          </button>
        </form>
        <p className="text-[11px] text-[#6B7280] mt-2">
          Pesagens offline ficam na fila até o animal sincronizar. Nada é perdido.
        </p>
      </section>

      {props.pendingPeso > 0 && (
        <p className="text-[12px] text-amber-900 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg flex items-center gap-2">
          <CloudUpload className="w-4 h-4 shrink-0" />
          {props.pendingPeso === 1
            ? "1 pesagem aguardando envio"
            : `${props.pendingPeso} pesagens aguardando envio`}
        </p>
      )}

      <section className="bg-white rounded-2xl ring-1 ring-black/5 overflow-hidden">
        <ListHeader count={props.pesagensView.length} />
        {props.pesagensView.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#6B7280]">Nenhuma pesagem ainda.</p>
        ) : (
          <ul className="divide-y divide-black/5">
            {props.pesagensView.map((p) => (
              <PesagemRow key={p.id} p={p} />
            ))}
          </ul>
        )}
      </section>

      <p className="text-center text-xs text-[#6B7280]">
        <Link to="/rebanho" className="text-[#1B4332] font-semibold underline">
          Abrir rebanho
        </Link>{" "}
        para ficha completa do animal
      </p>
    </div>
  );
}

function ListHeader({ count }: { count: number }) {
  return (
    <div className="px-4 py-3 border-b border-black/5 flex justify-between items-center">
      <h2 className="text-sm font-bold text-[#1B4332]">Histórico</h2>
      <span className="text-xs text-[#6B7280]">{count} registro(s)</span>
    </div>
  );
}

function PesagemRow({
  p,
}: {
  p: {
    id: string;
    brinco: string;
    data: string;
    peso: number;
    observacao?: string | null;
    syncStatus?: string;
    animal_id: string;
  };
}) {
  const [mapped, setMapped] = useState(!isLocalTempId(p.animal_id));

  useEffect(() => {
    if (!isLocalTempId(p.animal_id)) return;
    void getServerIdForLocal(p.animal_id).then((id) => setMapped(!!id));
  }, [p.animal_id]);

  const opState = derivePesoOperationalState({
    syncStatus: p.syncStatus,
    animalId: p.animal_id,
    hasMapping: mapped,
  });

  const badge = statusBadge(opState);
  const Icon = badge.icon;

  return (
    <li className="px-4 py-3 flex items-start justify-between gap-3">
      <div>
        <p className="font-bold text-[#1B4332]">
          Brinco {p.brinco} · {Number(p.peso).toFixed(1)} kg
        </p>
        <p className="text-xs text-[#6B7280]">{formatDateBR(p.data)}</p>
        {p.observacao && <p className="text-xs text-[#6B7280] mt-0.5">{p.observacao}</p>}
      </div>
      <span
        className={`text-[10px] font-bold uppercase px-2 py-1 rounded flex items-center gap-1 shrink-0 ${badge.className}`}
      >
        <Icon className="w-3 h-3" />
        {badge.label}
      </span>
    </li>
  );
}

function statusBadge(state: ReturnType<typeof derivePesoOperationalState>) {
  switch (state) {
    case "SYNCED":
      return { label: "Sincronizado", className: "bg-emerald-100 text-emerald-800", icon: CheckCircle2 };
    case "SYNCING":
      return { label: "Enviando", className: "bg-blue-100 text-blue-800", icon: CloudUpload };
    case "WAITING_ANIMAL_RECONCILIATION":
      return { label: "Aguardando animal", className: "bg-amber-100 text-amber-900", icon: Clock };
    case "CONFLICT":
      return { label: "Revisão", className: "bg-amber-100 text-amber-900", icon: AlertCircle };
    default:
      return { label: "Local", className: "bg-slate-100 text-slate-700", icon: Clock };
  }
}
