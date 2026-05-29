import { FormEvent, useMemo, useState } from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from "recharts";
import {
  X, Scale, TrendingUp, TrendingDown, Minus, Trash2, Plus, Radio, Pencil, AlertTriangle,
  Beef, Calendar, Tag, Syringe, HeartPulse, Dna, Clock, Shield, Baby,
  FileText, History, CalendarDays, Package,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { notifyPersistOutcome } from "@/lib/persist-toast";
import { formatDateBR, useFazendaLocalData, type AnimalLocal, type RegistroOperacionalLocal } from "@/lib/local-store";
import { cn } from "@/lib/utils";
import ConfirmDelete from "@/components/ConfirmDelete";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAnimalHistorico, type AplicacaoSanitariaRow } from "@/hooks/useAnimalHistorico";
import { formatarDoseSanitaria, formatarMoeda } from "@/lib/animal-sanitario";
import {
  buildAnimalTimeline,
  calcularIdade,
  diasCarenciaRestantes,
  filtrarRegistrosReproducao,
  filtrarRegistrosSanitario,
  type TimelineEvent,
  type TimelineEventKind,
} from "@/lib/animal-timeline";
import { loadManejoFromAnimal } from "@/components/ManejoReprodutivoCard";

interface Props {
  animal: AnimalLocal;
  onClose: () => void;
}

type TabId = "geral" | "peso" | "sanitario" | "reproducao" | "historico";

const STATUS_REPRODUTIVO: Record<string, { label: string; tone: string }> = {
  lactante: { label: "Lactante", tone: "bg-sky-500/10 text-sky-700" },
  prenha: { label: "Prenha", tone: "bg-success/10 text-success" },
  vazia: { label: "Vazia", tone: "bg-muted text-muted-foreground" },
  inapta: { label: "Inapta", tone: "bg-danger/10 text-danger" },
};

export default function AnimalDetalhe({ animal, onClose }: Props) {
  const { data, addPesagem, updatePesagem, removePesagem } = useFazendaLocalData();
  const { data: historico, isLoading: carregandoHistorico } = useAnimalHistorico(animal.id, animal.brinco);
  const [aba, setAba] = useState<TabId>("geral");

  const femea = animal.sexo === "femea";
  const marca = data.marcas.find((m) => m.id === animal.marca_id);

  const pesagens = useMemo(
    () =>
      data.pesagens
        .filter((p) => p.animal_id === animal.id)
        .sort((a, b) => a.data.localeCompare(b.data)),
    [data.pesagens, animal.id],
  );

  const stats = useMemo(() => {
    if (pesagens.length === 0) return null;
    const first = pesagens[0];
    const last = pesagens[pesagens.length - 1];
    const ganhoTotal = last.peso - first.peso;
    const dias = Math.max(
      1,
      Math.round((new Date(last.data).getTime() - new Date(first.data).getTime()) / 86_400_000),
    );
    const gmd = ganhoTotal / dias;
    const arrobas = last.peso / 30;
    const previous = pesagens.length > 1 ? pesagens[pesagens.length - 2] : null;
    const variacao = previous ? last.peso - previous.peso : 0;
    return { first, last, ganhoTotal, dias, gmd, arrobas, variacao };
  }, [pesagens]);

  const vacinas = historico?.vacinas ?? [];
  const aplicacoes = historico?.aplicacoes ?? [];
  const coberturas = historico?.coberturas ?? [];

  const registrosSanitario = useMemo(
    () => filtrarRegistrosSanitario(data.registros, animal.id, animal.brinco),
    [data.registros, animal.id, animal.brinco],
  );

  const registrosReproducao = useMemo(
    () => filtrarRegistrosReproducao(data.registros, animal.id, animal.brinco),
    [data.registros, animal.id, animal.brinco],
  );

  const timeline = useMemo(
    () =>
      buildAnimalTimeline({
        animal,
        pesagens,
        vacinas,
        aplicacoes,
        coberturas,
        registros: data.registros,
      }),
    [animal, pesagens, vacinas, aplicacoes, coberturas, data.registros],
  );

  const manejo = useMemo(() => loadManejoFromAnimal(animal), [animal]);

  const temReproducao =
    femea ||
    manejo.iatf ||
    coberturas.length > 0 ||
    registrosReproducao.length > 0 ||
    !!animal.status_reprodutivo;

  const contadores = {
    peso: pesagens.length,
    sanitario: aplicacoes.length + vacinas.length + registrosSanitario.length,
    reproducao: coberturas.length + registrosReproducao.length + (manejo.iatf ? 1 : 0),
    historico: timeline.length,
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="bg-background w-full sm:max-w-3xl sm:rounded-3xl rounded-t-3xl shadow-2xl max-h-[95vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="relative shrink-0 border-b border-border bg-background/95 backdrop-blur">
          <span
            aria-hidden
            className={cn(
              "absolute left-0 top-0 bottom-0 w-1.5 rounded-tl-3xl sm:rounded-tl-3xl",
              femea ? "bg-pink-400" : "bg-sky-500",
            )}
          />
          <div className="px-6 py-5 flex items-start justify-between gap-3">
            <div className="min-w-0 pl-2">
              <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground font-bold">
                Ficha do animal
              </p>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <h2 className="text-2xl font-extrabold text-foreground truncate">
                  Brinco {animal.brinco}
                </h2>
                <span className="text-sm font-bold text-gold">{animal.categoria}</span>
                <StatusBadge status={animal.status} />
                {animal.status_reprodutivo && STATUS_REPRODUTIVO[animal.status_reprodutivo] && (
                  <span className={cn(
                    "text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full",
                    STATUS_REPRODUTIVO[animal.status_reprodutivo].tone,
                  )}>
                    {STATUS_REPRODUTIVO[animal.status_reprodutivo].label}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {animal.raca || "Sem raça"} · {femea ? "Fêmea" : "Macho"}
                {animal.lote && <> · Lote {animal.lote}</>}
                {animal.rfid_brinco && (
                  <span className="ml-2 inline-flex items-center gap-1 text-primary font-semibold">
                    <Radio className="w-3 h-3" /> RFID {animal.rfid_brinco}
                  </span>
                )}
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-muted text-muted-foreground flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* KPIs rápidos */}
          <div className="px-6 pb-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <MiniKpi icon={<Scale className="w-3.5 h-3.5" />} label="Peso" value={
              stats ? `${stats.last.peso.toLocaleString("pt-BR")} kg` : animal.peso_atual ? `${animal.peso_atual} kg` : "—"
            } />
            <MiniKpi icon={<Calendar className="w-3.5 h-3.5" />} label="Idade" value={calcularIdade(animal.data_nascimento)} />
            <MiniKpi icon={<Tag className="w-3.5 h-3.5" />} label="GMD" value={
              stats ? `${stats.gmd.toFixed(2).replace(".", ",")} kg/d` : "—"
            } />
            <MiniKpi icon={<Shield className="w-3.5 h-3.5" />} label="Sanitário" value={
              contadores.sanitario > 0 ? `${contadores.sanitario} reg.` : "Sem reg."
            } />
          </div>
        </div>

        {/* Abas */}
        <Tabs value={aba} onValueChange={(v) => setAba(v as TabId)} className="flex flex-col flex-1 min-h-0">
          <div className="shrink-0 px-4 pt-2 pb-1 border-b border-border overflow-x-auto">
            <TabsList className="inline-flex h-auto w-max min-w-full sm:min-w-0 bg-muted/60 p-1 gap-0.5">
              <TabTrigger value="geral" icon={<Beef className="w-3.5 h-3.5" />}>Geral</TabTrigger>
              <TabTrigger value="peso" icon={<Scale className="w-3.5 h-3.5" />} count={contadores.peso}>Peso</TabTrigger>
              <TabTrigger value="sanitario" icon={<Syringe className="w-3.5 h-3.5" />} count={contadores.sanitario}>Sanitário</TabTrigger>
              {temReproducao && (
                <TabTrigger value="reproducao" icon={<HeartPulse className="w-3.5 h-3.5" />} count={contadores.reproducao}>
                  Reprodução
                </TabTrigger>
              )}
              <TabTrigger value="historico" icon={<History className="w-3.5 h-3.5" />} count={contadores.historico}>
                Histórico
              </TabTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto">
            <TabsContent value="geral" className="mt-0 p-6 space-y-5">
              <AbaGeral animal={animal} marca={marca} stats={stats} />
            </TabsContent>

            <TabsContent value="peso" className="mt-0 p-6">
              <AbaPeso
                animal={animal}
                pesagens={pesagens}
                stats={stats}
                addPesagem={addPesagem}
                updatePesagem={updatePesagem}
                removePesagem={removePesagem}
              />
            </TabsContent>

            <TabsContent value="sanitario" className="mt-0 p-6 space-y-5">
              <AbaSanitario
                aplicacoes={aplicacoes}
                vacinas={vacinas}
                registros={registrosSanitario}
                carregando={carregandoHistorico}
              />
            </TabsContent>

            {temReproducao && (
              <TabsContent value="reproducao" className="mt-0 p-6 space-y-5">
                <AbaReproducao
                  animal={animal}
                  manejo={manejo}
                  coberturas={coberturas}
                  registros={registrosReproducao}
                  carregando={carregandoHistorico}
                />
              </TabsContent>
            )}

            <TabsContent value="historico" className="mt-0 p-6">
              <AbaHistorico eventos={timeline} carregando={carregandoHistorico} />
            </TabsContent>
          </div>
        </Tabs>
      </div>
    </div>
  );
}

/* ─── Abas ─────────────────────────────────────────────────────────────── */

type PesoStats = {
  first: { data: string; peso: number };
  last: { data: string; peso: number };
  ganhoTotal: number;
  dias: number;
  gmd: number;
  arrobas: number;
  variacao: number;
};

function AbaGeral({
  animal,
  marca,
  stats,
}: {
  animal: AnimalLocal;
  marca?: { sigla: string; descricao?: string | null };
  stats: PesoStats | null;
}) {
  const femea = animal.sexo === "femea";

  return (
    <>
      <SectionCard titulo="Identificação" icon={<Tag className="w-4 h-4" />}>
        <InfoGrid>
          <InfoItem label="Brinco" value={animal.brinco} destaque />
          <InfoItem label="Categoria" value={animal.categoria} />
          <InfoItem label="Raça" value={animal.raca || "—"} />
          <InfoItem label="Sexo" value={femea ? "Fêmea" : "Macho"} />
          <InfoItem label="Pelagem" value={animal.cor_pelagem || "—"} />
          <InfoItem label="Data nascimento" value={animal.data_nascimento ? formatDateBR(animal.data_nascimento) : "—"} />
          <InfoItem label="Idade" value={calcularIdade(animal.data_nascimento)} />
          <InfoItem label="Lote / pasto" value={animal.lote || "—"} />
          <InfoItem label="Marca ferro" value={marca ? `${marca.sigla}${marca.descricao ? ` — ${marca.descricao}` : ""}` : "—"} />
          <InfoItem label="RFID" value={animal.rfid_brinco || "Não vinculado"} />
          <InfoItem label="Status" value={animal.status === "ativo" ? "Ativo" : animal.status === "vendido" ? "Vendido" : "Morto"} />
          {animal.data_pesagem && (
            <InfoItem label="Última pesagem" value={formatDateBR(animal.data_pesagem)} />
          )}
        </InfoGrid>
      </SectionCard>

      {(animal.pai_brinco || animal.mae_brinco || animal.pai_nome || animal.mae_nome) && (
        <SectionCard titulo="Genealogia" icon={<Dna className="w-4 h-4" />}>
          <div className="grid sm:grid-cols-2 gap-3">
            <GenealogiaCard
              titulo="Pai"
              brinco={animal.pai_brinco}
              nome={animal.pai_nome}
              registro={animal.pai_registro}
            />
            <GenealogiaCard
              titulo="Mãe"
              brinco={animal.mae_brinco}
              nome={animal.mae_nome}
              registro={animal.mae_registro}
            />
          </div>
        </SectionCard>
      )}

      {femea && (animal.status_reprodutivo || animal.data_protocolo) && (
        <SectionCard titulo="Status reprodutivo" icon={<Baby className="w-4 h-4" />}>
          <InfoGrid>
            <InfoItem
              label="Situação"
              value={
                animal.status_reprodutivo
                  ? STATUS_REPRODUTIVO[animal.status_reprodutivo]?.label ?? animal.status_reprodutivo
                  : "—"
              }
            />
            <InfoItem
              label="Início do protocolo"
              value={animal.data_protocolo ? formatDateBR(animal.data_protocolo) : "—"}
            />
          </InfoGrid>
        </SectionCard>
      )}

      {stats && (
        <SectionCard titulo="Desempenho de peso" icon={<Scale className="w-4 h-4" />}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Kpi label="Peso atual" value={`${stats.last.peso.toLocaleString("pt-BR")} kg`} accent="primary" icon={<Scale className="w-4 h-4" />} />
            <Kpi label="Arrobas" value={`${stats.arrobas.toFixed(1).replace(".", ",")} @`} accent="gold" />
            <Kpi
              label="GMD"
              value={`${stats.gmd.toFixed(2).replace(".", ",")} kg/dia`}
              accent={stats.gmd >= 0 ? "success" : "danger"}
              icon={stats.gmd > 0 ? <TrendingUp className="w-4 h-4" /> : stats.gmd < 0 ? <TrendingDown className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
            />
            <Kpi
              label="Ganho total"
              value={`${stats.ganhoTotal >= 0 ? "+" : ""}${stats.ganhoTotal.toFixed(1).replace(".", ",")} kg`}
              accent={stats.ganhoTotal >= 0 ? "success" : "danger"}
            />
          </div>
        </SectionCard>
      )}

      {animal.observacao && (
        <SectionCard titulo="Observações" icon={<FileText className="w-4 h-4" />}>
          <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap">{animal.observacao}</p>
        </SectionCard>
      )}
    </>
  );
}

function AbaPeso({
  animal,
  pesagens,
  stats,
  addPesagem,
  updatePesagem,
  removePesagem,
}: {
  animal: AnimalLocal;
  pesagens: Array<{ id: string; data: string; peso: number }>;
  stats: PesoStats | null;
  addPesagem: ReturnType<typeof useFazendaLocalData>["addPesagem"];
  updatePesagem: ReturnType<typeof useFazendaLocalData>["updatePesagem"];
  removePesagem: ReturnType<typeof useFazendaLocalData>["removePesagem"];
}) {
  const [novoPeso, setNovoPeso] = useState("");
  const [novaData, setNovaData] = useState(() => new Date().toISOString().slice(0, 10));
  const [editandoPesagem, setEditandoPesagem] = useState<string | null>(null);
  const [confirmarPesagem, setConfirmarPesagem] = useState<{ id: string; label: string } | null>(null);

  const chartData = pesagens.map((p) => ({
    data: formatDateBR(p.data),
    peso: p.peso,
    arrobas: Number((p.peso / 30).toFixed(1)),
  }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const peso = Number(novoPeso);
    if (!Number.isFinite(peso) || peso <= 0) {
      toast({ title: "Peso inválido" });
      return;
    }
    if (editandoPesagem) {
      const outcome = await updatePesagem(editandoPesagem, { data: novaData, peso });
      notifyPersistOutcome(outcome, { persistedTitle: "Pesagem atualizada no servidor" });
      if (outcome.status === "persisted") setEditandoPesagem(null);
    } else {
      const outcome = await addPesagem({ animal_id: animal.id, data: novaData, peso });
      notifyPersistOutcome(outcome, { persistedTitle: "Pesagem confirmada no servidor" });
    }
    setNovoPeso("");
    setNovaData(new Date().toISOString().slice(0, 10));
  }

  function editarPesagem(p: { id: string; data: string; peso: number }) {
    setEditandoPesagem(p.id);
    setNovaData(p.data);
    setNovoPeso(String(p.peso));
  }

  const contagemPorData = pesagens.reduce<Record<string, number>>((acc, p) => {
    acc[p.data] = (acc[p.data] || 0) + 1;
    return acc;
  }, {});
  const datasDuplicadas = Object.entries(contagemPorData).filter(([, n]) => n > 1);
  const totalDuplicadas = datasDuplicadas.reduce((s, [, n]) => s + n, 0);

  return (
    <div className="space-y-6">
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Kpi label="Peso atual" value={`${stats.last.peso.toLocaleString("pt-BR")} kg`} accent="primary" icon={<Scale className="w-4 h-4" />} />
          <Kpi label="Arrobas" value={`${stats.arrobas.toFixed(1).replace(".", ",")} @`} accent="gold" />
          <Kpi
            label="GMD"
            value={`${stats.gmd.toFixed(2).replace(".", ",")} kg/dia`}
            accent={stats.gmd >= 0 ? "success" : "danger"}
            icon={stats.gmd > 0 ? <TrendingUp className="w-4 h-4" /> : stats.gmd < 0 ? <TrendingDown className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
          />
          <Kpi
            label="Última variação"
            value={`${stats.variacao >= 0 ? "+" : ""}${stats.variacao.toFixed(1).replace(".", ",")} kg`}
            accent={stats.variacao >= 0 ? "success" : "danger"}
          />
        </div>
      )}

      <SectionCard titulo="Curva de peso" icon={<TrendingUp className="w-4 h-4" />} extra={
        <span className="text-xs text-muted-foreground font-semibold">
          {pesagens.length} {pesagens.length === 1 ? "pesagem" : "pesagens"}
        </span>
      }>
        {chartData.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center text-center text-muted-foreground gap-2">
            <Scale className="w-10 h-10 opacity-40" />
            <p className="text-sm">Nenhuma pesagem registrada ainda.</p>
          </div>
        ) : (
          <>
            <div className="h-56 w-full">
              <ResponsiveContainer>
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="data" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} />
                  <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} width={48} unit=" kg" />
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 12, fontSize: 12 }}
                    formatter={(value: number, name) => name === "peso" ? [`${value.toLocaleString("pt-BR")} kg`, "Peso"] : [`${value} @`, "Arrobas"]}
                  />
                  {stats && (
                    <ReferenceLine y={stats.first.peso} stroke="hsl(var(--muted-foreground))" strokeDasharray="4 4" label={{ value: "Inicial", position: "insideTopLeft", fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />
                  )}
                  <Line type="monotone" dataKey="peso" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 4, fill: "hsl(var(--primary))", strokeWidth: 0 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {stats && (
              <p className="text-xs text-muted-foreground mt-3">
                Período de {formatDateBR(stats.first.data)} a {formatDateBR(stats.last.data)} · {stats.dias} dias ·{" "}
                <span className={cn("font-bold", stats.ganhoTotal >= 0 ? "text-success" : "text-danger")}>
                  {stats.ganhoTotal >= 0 ? "+" : ""}{stats.ganhoTotal.toFixed(1).replace(".", ",")} kg
                </span> no total.
              </p>
            )}
          </>
        )}
      </SectionCard>

      <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-[var(--shadow-card)] space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-extrabold text-foreground text-sm uppercase tracking-wide flex items-center gap-2">
            <Plus className="w-4 h-4" /> {editandoPesagem ? "Editar pesagem" : "Nova pesagem"}
          </h3>
          {editandoPesagem && (
            <button type="button" onClick={() => { setEditandoPesagem(null); setNovoPeso(""); setNovaData(new Date().toISOString().slice(0, 10)); }} className="text-xs font-bold text-muted-foreground hover:text-foreground">
              Cancelar
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input type="date" className="form-input" value={novaData} onChange={(e) => setNovaData(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
          <input type="number" step="0.1" min="0" inputMode="decimal" className="form-input sm:col-span-1" placeholder="Peso (kg)" value={novoPeso} onChange={(e) => setNovoPeso(e.target.value)} />
          <button className="h-11 rounded-xl bg-primary text-primary-foreground font-extrabold hover:bg-primary-light transition-colors">
            {editandoPesagem ? "Salvar" : "Registrar"}
          </button>
        </div>
      </form>

      <section className="bg-card border border-border rounded-2xl shadow-[var(--shadow-card)] overflow-hidden">
        <header className="px-5 py-4 border-b border-border flex items-center justify-between">
          <h3 className="font-extrabold text-foreground text-sm uppercase tracking-wide">Histórico de pesagens</h3>
          {datasDuplicadas.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-warning/15 text-warning">
              <AlertTriangle className="w-3.5 h-3.5" />
              {datasDuplicadas.length} {datasDuplicadas.length === 1 ? "data duplicada" : "datas duplicadas"}
            </span>
          )}
        </header>

        {datasDuplicadas.length > 0 && (
          <div className="px-5 py-3 bg-warning/10 border-b border-warning/30 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <div className="text-xs text-foreground/90 leading-relaxed">
              <p className="font-bold text-warning">
                Pesagens duplicadas ({totalDuplicadas} registros em {datasDuplicadas.length} {datasDuplicadas.length === 1 ? "data" : "datas"})
              </p>
              <p className="text-muted-foreground mt-0.5">
                Datas: {datasDuplicadas.map(([d]) => formatDateBR(d)).join(", ")}.
              </p>
            </div>
          </div>
        )}

        {pesagens.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground">Sem registros.</p>
        ) : (
          <ul className="divide-y divide-border">
            {[...pesagens].reverse().map((p, idx, arr) => {
              const prev = arr[idx + 1];
              const delta = prev ? p.peso - prev.peso : 0;
              const duplicada = (contagemPorData[p.data] || 0) > 1;
              return (
                <li key={p.id} className={cn("px-5 py-3 flex items-center justify-between gap-3", duplicada && "bg-warning/5")}>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-foreground text-sm">{formatDateBR(p.data)}</p>
                      {duplicada && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-warning/20 text-warning">
                          <AlertTriangle className="w-3 h-3" /> Duplicada
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.peso.toLocaleString("pt-BR")} kg · {(p.peso / 30).toFixed(1).replace(".", ",")} @
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {prev && (
                      <span className={cn(
                        "text-xs font-bold tabular-nums px-2 py-1 rounded-md",
                        delta > 0 ? "bg-success/10 text-success" : delta < 0 ? "bg-danger/10 text-danger" : "bg-muted text-muted-foreground",
                      )}>
                        {delta > 0 ? "+" : ""}{delta.toFixed(1).replace(".", ",")} kg
                      </span>
                    )}
                    <button onClick={() => editarPesagem(p)} className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center" aria-label="Editar pesagem">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => setConfirmarPesagem({ id: p.id, label: `${formatDateBR(p.data)} · ${p.peso.toLocaleString("pt-BR")} kg` })} className="w-8 h-8 rounded-lg bg-danger/10 text-danger flex items-center justify-center" aria-label="Excluir pesagem">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ConfirmDelete
        open={!!confirmarPesagem}
        onOpenChange={(o) => !o && setConfirmarPesagem(null)}
        description={confirmarPesagem ? <>A pesagem <strong>{confirmarPesagem.label}</strong> será removida permanentemente.</> : null}
        confirmLabel="Excluir pesagem"
        onConfirm={() => {
          if (!confirmarPesagem) return;
          removePesagem(confirmarPesagem.id);
          if (editandoPesagem === confirmarPesagem.id) { setEditandoPesagem(null); setNovoPeso(""); }
          toast({ title: "Pesagem excluída" });
          setConfirmarPesagem(null);
        }}
      />
    </div>
  );
}

function AbaSanitario({
  aplicacoes,
  vacinas,
  registros,
  carregando,
}: {
  aplicacoes: AplicacaoSanitariaRow[];
  vacinas: Array<{ id: string; produto: string; data: string; dose: string | null; carencia_dias: number; lote_produto: string | null; observacao: string | null }>;
  registros: RegistroOperacionalLocal[];
  carregando: boolean;
}) {
  const total = aplicacoes.length + vacinas.length + registros.length;

  const resumo = useMemo(() => {
    const proximas = aplicacoes
      .map((a) => a.proxima_aplicacao)
      .filter(Boolean)
      .sort() as string[];
    const emCarencia = aplicacoes.filter((a) => {
      const rest = diasCarenciaRestantes(a.data, a.carencia_dias);
      return rest !== null && rest > 0;
    });
    const totalMl = aplicacoes
      .filter((a) => a.unidade === "ml")
      .reduce((s, a) => s + a.dose_por_animal, 0);
    return { proxima: proximas[0] ?? null, emCarencia: emCarencia.length, totalMl };
  }, [aplicacoes]);

  if (carregando && total === 0) {
    return <EmptyTab message="Carregando histórico sanitário…" />;
  }

  if (total === 0) {
    return (
      <EmptyTab
        icon={<Syringe className="w-10 h-10 opacity-40" />}
        message="Nenhuma aplicação, vacina ou manejo sanitário registrado para este animal."
      />
    );
  }

  return (
    <>
      {aplicacoes.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <MiniKpi icon={<Syringe className="w-3.5 h-3.5" />} label="Aplicações" value={String(aplicacoes.length)} />
          {resumo.totalMl > 0 && (
            <MiniKpi icon={<Package className="w-3.5 h-3.5" />} label="Total aplicado" value={`${resumo.totalMl.toLocaleString("pt-BR")} ml`} />
          )}
          {resumo.proxima && (
            <MiniKpi icon={<CalendarDays className="w-3.5 h-3.5" />} label="Próxima" value={formatDateBR(resumo.proxima)} />
          )}
        </div>
      )}

      {aplicacoes.length > 0 && (
        <SectionCard titulo="Aplicações deste animal" icon={<Syringe className="w-4 h-4" />} extra={
          <span className="text-xs text-muted-foreground">{aplicacoes.length} registro{aplicacoes.length === 1 ? "" : "s"}</span>
        }>
          <ul className="space-y-3 -mx-1">
            {aplicacoes.map((a) => {
              const carenciaRest = diasCarenciaRestantes(a.data, a.carencia_dias);
              const emCarencia = carenciaRest !== null && carenciaRest > 0;
              return (
                <li key={a.id} className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-extrabold text-foreground text-sm">{a.produto_nome}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        {a.status && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gold/15 text-gold">
                            {a.status}
                          </span>
                        )}
                        {a.categoria && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                            {a.categoria}
                          </span>
                        )}
                        {emCarencia && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-warning/15 text-warning">
                            Carência {carenciaRest}d
                          </span>
                        )}
                        {!emCarencia && a.carencia_dias > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-success/10 text-success">
                            Liberado
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-lg font-extrabold text-primary tabular-nums leading-none">
                        {formatarDoseSanitaria(a.dose_por_animal, a.unidade)}
                      </p>
                      <p className="text-[10px] text-muted-foreground font-semibold mt-0.5">por animal</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <CalendarDays className="w-3.5 h-3.5" /> {formatDateBR(a.data)}
                    </span>
                    {a.carencia_dias > 0 && (
                      <span>Carência: {a.carencia_dias} dia{a.carencia_dias === 1 ? "" : "s"}</span>
                    )}
                    {a.proxima_aplicacao && (
                      <span className="text-primary font-semibold">
                        Próxima: {formatDateBR(a.proxima_aplicacao)}
                      </span>
                    )}
                  </div>

                  {(a.custo_por_animal > 0 || a.total_consumido > 0) && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {a.custo_por_animal > 0 && (
                        <div className="rounded-lg bg-gold/10 px-2.5 py-1.5">
                          <p className="text-[9px] uppercase tracking-wide font-bold text-muted-foreground">Custo deste animal</p>
                          <p className="text-sm font-extrabold text-gold tabular-nums">{formatarMoeda(a.custo_por_animal)}</p>
                        </div>
                      )}
                      {a.total_consumido > 0 && (
                        <div className="rounded-lg bg-muted/50 px-2.5 py-1.5">
                          <p className="text-[9px] uppercase tracking-wide font-bold text-muted-foreground">Consumo (lote)</p>
                          <p className="text-sm font-extrabold text-foreground tabular-nums">
                            {a.total_consumido.toLocaleString("pt-BR")} {a.unidade}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {a.observacao && (
                    <p className="text-xs text-muted-foreground border-t border-border/50 pt-2">{a.observacao}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}

      {vacinas.length > 0 && (
        <SectionCard titulo="Vacinas (registro individual)" icon={<Shield className="w-4 h-4" />} extra={
          <span className="text-xs text-muted-foreground">{vacinas.length} registro{vacinas.length === 1 ? "" : "s"}</span>
        }>
          <ul className="divide-y divide-border -mx-1">
            {vacinas.map((v) => {
              const carenciaRest = diasCarenciaRestantes(v.data, v.carencia_dias);
              const emCarencia = carenciaRest !== null && carenciaRest > 0;
              return (
                <li key={v.id} className="py-3 px-1 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-foreground text-sm">{v.produto}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDateBR(v.data)}
                      {v.dose && <> · {v.dose}</>}
                      {v.lote_produto && <> · Lote {v.lote_produto}</>}
                    </p>
                    {v.observacao && <p className="text-xs text-muted-foreground mt-1">{v.observacao}</p>}
                  </div>
                  {emCarencia ? (
                    <span className="shrink-0 text-[10px] font-bold px-2 py-1 rounded-full bg-warning/15 text-warning">
                      Carência {carenciaRest}d
                    </span>
                  ) : v.carencia_dias > 0 ? (
                    <span className="shrink-0 text-[10px] font-bold px-2 py-1 rounded-full bg-success/10 text-success">
                      Liberado
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}

      {registros.length > 0 && (
        <SectionCard titulo="Manejos locais" icon={<Shield className="w-4 h-4" />}>
          <ul className="divide-y divide-border -mx-1">
            {registros.map((r) => (
              <li key={r.id} className="py-3 px-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-foreground text-sm">{r.titulo}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDateBR(r.data)}
                      {typeof r.campos.categoria === "string" && r.campos.categoria && <> · {r.campos.categoria}</>}
                      {typeof r.campos.dose === "string" && r.campos.dose && <> · {r.campos.dose}</>}
                    </p>
                    {r.observacao && <p className="text-xs text-muted-foreground mt-1">{r.observacao}</p>}
                  </div>
                  {r.status && (
                    <span className="shrink-0 text-[10px] font-bold px-2 py-1 rounded-full bg-primary/10 text-primary">
                      {r.status}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </>
  );
}

function AbaReproducao({
  animal,
  manejo,
  coberturas,
  registros,
  carregando,
}: {
  animal: AnimalLocal;
  manejo: ReturnType<typeof loadManejoFromAnimal>;
  coberturas: Array<{ id: string; data: string; tipo: string; status: string; data_diagnostico: string | null; data_prevista_parto: string | null; touro_identificacao: string | null; observacao: string | null }>;
  registros: RegistroOperacionalLocal[];
  carregando: boolean;
}) {
  const temManejo = manejo.iatf || manejo.monta_natural;
  const total = coberturas.length + registros.length + (temManejo ? 1 : 0);

  if (carregando && total === 0 && !animal.status_reprodutivo) {
    return <EmptyTab message="Carregando histórico reprodutivo…" />;
  }

  return (
    <>
      {(animal.status_reprodutivo || animal.data_protocolo) && (
        <SectionCard titulo="Situação atual" icon={<HeartPulse className="w-4 h-4" />}>
          <InfoGrid>
            <InfoItem
              label="Status"
              value={animal.status_reprodutivo ? STATUS_REPRODUTIVO[animal.status_reprodutivo]?.label ?? animal.status_reprodutivo : "—"}
            />
            <InfoItem label="Protocolo desde" value={animal.data_protocolo ? formatDateBR(animal.data_protocolo) : "—"} />
          </InfoGrid>
        </SectionCard>
      )}

      {temManejo && (
        <SectionCard titulo="Protocolo IATF / Monta" icon={<Syringe className="w-4 h-4" />}>
          <div className="space-y-3">
            {manejo.data_iatf && (
              <EtapaReprodutiva
                titulo="1ª Inseminação (IATF)"
                data={manejo.data_iatf}
                campos={[
                  ["Touro", manejo.iatf_touro_nome],
                  ["Registro", manejo.iatf_touro_registro],
                  ["Partida sêmen", manejo.iatf_semen_partida],
                  ["Central", manejo.iatf_semen_central],
                  ["Inseminador", manejo.iatf_inseminador],
                ]}
                diagnostico={manejo.data_diagnostico1 ? { data: manejo.data_diagnostico1, resultado: manejo.resultado_diagnostico1 } : undefined}
              />
            )}
            {manejo.data_iatf2 && (
              <EtapaReprodutiva
                titulo="2ª Inseminação (Repescagem)"
                data={manejo.data_iatf2}
                campos={[
                  ["Touro", manejo.iatf2_touro_nome],
                  ["Registro", manejo.iatf2_touro_registro],
                  ["Partida sêmen", manejo.iatf2_semen_partida],
                  ["Central", manejo.iatf2_semen_central],
                  ["Inseminador", manejo.iatf2_inseminador],
                ]}
                diagnostico={manejo.data_diagnostico2 ? { data: manejo.data_diagnostico2, resultado: manejo.resultado_diagnostico2 } : undefined}
              />
            )}
            {manejo.monta_natural && manejo.data_monta && (
              <EtapaReprodutiva
                titulo="Monta natural"
                data={manejo.data_monta}
                campos={[
                  ["Touro", manejo.monta_touro_nome],
                  ["Brinco touro", manejo.monta_touro_brinco],
                ]}
                diagnostico={manejo.data_diagnostico3 ? { data: manejo.data_diagnostico3, resultado: manejo.resultado_diagnostico3 } : undefined}
              />
            )}
          </div>
        </SectionCard>
      )}

      {coberturas.length > 0 && (
        <SectionCard titulo="Coberturas registradas" icon={<Baby className="w-4 h-4" />}>
          <ul className="divide-y divide-border -mx-1">
            {coberturas.map((c) => (
              <li key={c.id} className="py-3 px-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-foreground text-sm capitalize">{c.tipo.replace(/_/g, " ")}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDateBR(c.data)}
                      {c.touro_identificacao && <> · Touro: {c.touro_identificacao}</>}
                    </p>
                    {c.data_prevista_parto && (
                      <p className="text-xs text-primary font-semibold mt-1">
                        Parto previsto: {formatDateBR(c.data_prevista_parto)}
                      </p>
                    )}
                    {c.data_diagnostico && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Diagnóstico: {formatDateBR(c.data_diagnostico)}
                      </p>
                    )}
                    {c.observacao && <p className="text-xs text-muted-foreground mt-1">{c.observacao}</p>}
                  </div>
                  <span className={cn(
                    "shrink-0 text-[10px] font-bold px-2 py-1 rounded-full capitalize",
                    c.status === "prenha" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground",
                  )}>
                    {c.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {registros.length > 0 && (
        <SectionCard titulo="Eventos reprodutivos" icon={<Clock className="w-4 h-4" />}>
          <ul className="divide-y divide-border -mx-1">
            {registros.map((r) => (
              <li key={r.id} className="py-3 px-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-foreground text-sm">{r.titulo}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formatDateBR(r.data)}
                      {typeof r.campos.tipo === "string" && r.campos.tipo && <> · {r.campos.tipo}</>}
                    </p>
                    {r.observacao && <p className="text-xs text-muted-foreground mt-1">{r.observacao}</p>}
                  </div>
                  {r.status && (
                    <span className="shrink-0 text-[10px] font-bold px-2 py-1 rounded-full bg-gold/15 text-gold">
                      {r.status}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {total === 0 && !animal.status_reprodutivo && (
        <EmptyTab
          icon={<HeartPulse className="w-10 h-10 opacity-40" />}
          message="Nenhum evento reprodutivo registrado para este animal."
        />
      )}
    </>
  );
}

function AbaHistorico({ eventos, carregando }: { eventos: TimelineEvent[]; carregando: boolean }) {
  if (carregando && eventos.length <= 1) {
    return <EmptyTab message="Montando linha do tempo…" />;
  }

  return (
    <SectionCard titulo="Linha do tempo completa" icon={<History className="w-4 h-4" />} extra={
      <span className="text-xs text-muted-foreground">{eventos.length} eventos</span>
    }>
      <ol className="relative border-l-2 border-border ml-3 space-y-0">
        {eventos.map((ev, i) => (
          <li key={ev.id} className="relative pl-6 pb-5 last:pb-0">
            <span className={cn(
              "absolute -left-[9px] top-1 w-4 h-4 rounded-full border-2 border-background flex items-center justify-center",
              timelineDotColor(ev.kind),
            )}>
              <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
            </span>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                  {formatDateBR(ev.data)} · {timelineKindLabel(ev.kind)}
                </p>
                <p className="font-bold text-foreground text-sm mt-0.5">{ev.titulo}</p>
                {ev.detalhe && <p className="text-xs text-muted-foreground mt-0.5">{ev.detalhe}</p>}
              </div>
              {ev.status && (
                <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                  {ev.status}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
    </SectionCard>
  );
}

/* ─── Componentes auxiliares ───────────────────────────────────────────── */

function TabTrigger({ value, icon, children, count }: { value: string; icon: React.ReactNode; children: React.ReactNode; count?: number }) {
  return (
    <TabsTrigger
      value={value}
      className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg data-[state=active]:bg-background data-[state=active]:shadow-sm"
    >
      {icon}
      {children}
      {count !== undefined && count > 0 && (
        <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary/15 text-primary text-[10px] font-extrabold flex items-center justify-center">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </TabsTrigger>
  );
}

function SectionCard({
  titulo, icon, children, extra,
}: {
  titulo: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <section className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-[var(--shadow-card)]">
      <header className="flex items-center justify-between mb-4 gap-2">
        <h3 className="font-extrabold text-foreground text-sm uppercase tracking-wide flex items-center gap-2">
          {icon} {titulo}
        </h3>
        {extra}
      </header>
      {children}
    </section>
  );
}

function InfoGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">{children}</div>;
}

function InfoItem({ label, value, destaque }: { label: string; value: string; destaque?: boolean }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground font-bold">{label}</p>
      <p className={cn("text-sm font-semibold mt-0.5", destaque ? "text-primary text-base font-extrabold" : "text-foreground")}>
        {value}
      </p>
    </div>
  );
}

function GenealogiaCard({
  titulo, brinco, nome, registro,
}: {
  titulo: string;
  brinco?: string | null;
  nome?: string | null;
  registro?: string | null;
}) {
  if (!brinco && !nome) return null;
  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
      <p className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground font-bold">{titulo}</p>
      {nome && <p className="font-bold text-foreground text-sm mt-1">{nome}</p>}
      {brinco && <p className="text-xs text-muted-foreground">Brinco {brinco}</p>}
      {registro && <p className="text-xs text-muted-foreground font-mono">Reg. {registro}</p>}
    </div>
  );
}

function EtapaReprodutiva({
  titulo, data, campos, diagnostico,
}: {
  titulo: string;
  data: string;
  campos: [string, string][];
  diagnostico?: { data: string; resultado: string };
}) {
  const preenchidos = campos.filter(([, v]) => v);
  return (
    <div className="rounded-xl border border-gold/25 bg-gold/[0.04] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-foreground">{titulo}</span>
        <span className="text-xs text-muted-foreground font-semibold">{formatDateBR(data)}</span>
      </div>
      {preenchidos.length > 0 && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          {preenchidos.map(([k, v]) => (
            <p key={k} className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground/80">{k}:</span> {v}
            </p>
          ))}
        </div>
      )}
      {diagnostico && (
        <div className={cn(
          "mt-2 pt-2 border-t border-border/50 flex items-center justify-between text-xs",
          diagnostico.resultado === "prenha" ? "text-success" : diagnostico.resultado === "vazia" ? "text-muted-foreground" : "text-foreground",
        )}>
          <span className="font-bold">Diagnóstico — {formatDateBR(diagnostico.data)}</span>
          {diagnostico.resultado && (
            <span className="font-extrabold uppercase">{diagnostico.resultado === "prenha" ? "Prenha ✓" : "Vazia"}</span>
          )}
        </div>
      )}
    </div>
  );
}

function EmptyTab({
  icon, message,
}: {
  icon?: React.ReactNode;
  message: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 gap-3">
      {icon}
      <p className="text-sm text-muted-foreground max-w-xs">{message}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    ativo: "bg-success/10 text-success",
    vendido: "bg-gold/15 text-gold",
    morto: "bg-muted text-muted-foreground",
  };
  const labels: Record<string, string> = { ativo: "Ativo", vendido: "Vendido", morto: "Morto" };
  return (
    <span className={cn("text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full", map[status] ?? map.ativo)}>
      {labels[status] ?? status}
    </span>
  );
}

function MiniKpi({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted/40 px-3 py-2 border border-border/40">
      <div className="flex items-center gap-1 text-muted-foreground">
        {icon}
        <span className="text-[9px] uppercase tracking-[0.14em] font-bold">{label}</span>
      </div>
      <p className="text-sm font-extrabold tabular-nums mt-0.5 truncate">{value}</p>
    </div>
  );
}

function Kpi({
  label, value, accent, icon,
}: {
  label: string; value: string;
  accent: "primary" | "gold" | "success" | "danger";
  icon?: React.ReactNode;
}) {
  const map = {
    primary: "text-primary bg-primary/10",
    gold: "text-gold bg-gold/10",
    success: "text-success bg-success/10",
    danger: "text-danger bg-danger/10",
  } as const;
  return (
    <div className="bg-card border border-border rounded-2xl p-3.5 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-2 mb-1.5">
        {icon && (
          <span className={cn("w-7 h-7 rounded-lg flex items-center justify-center", map[accent])}>
            {icon}
          </span>
        )}
        <span className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground font-bold">{label}</span>
      </div>
      <p className={cn("text-lg font-extrabold tabular-nums tracking-tight", map[accent].split(" ")[0])}>{value}</p>
    </div>
  );
}

function timelineKindLabel(kind: TimelineEventKind): string {
  const labels: Record<TimelineEventKind, string> = {
    cadastro: "Cadastro",
    pesagem: "Peso",
    vacina: "Vacina",
    aplicacao: "Aplicação",
    sanitario: "Sanitário",
    cobertura: "Cobertura",
    reproducao: "Reprodução",
    iatf: "IATF",
    diagnostico: "Diagnóstico",
    monta: "Monta",
  };
  return labels[kind];
}

function timelineDotColor(kind: TimelineEventKind): string {
  const colors: Record<TimelineEventKind, string> = {
    cadastro: "bg-muted text-muted-foreground",
    pesagem: "bg-primary/20 text-primary",
    vacina: "bg-success/20 text-success",
    aplicacao: "bg-emerald-500/20 text-emerald-600",
    sanitario: "bg-emerald-500/20 text-emerald-600",
    cobertura: "bg-gold/20 text-gold",
    reproducao: "bg-pink-400/20 text-pink-600",
    iatf: "bg-gold/20 text-gold",
    diagnostico: "bg-sky-500/20 text-sky-600",
    monta: "bg-primary/20 text-primary",
  };
  return colors[kind];
}
