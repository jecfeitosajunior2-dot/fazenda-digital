import { useMemo, useState } from "react";
import { BarChart3, Download, FileText, PieChart, TrendingDown, TrendingUp } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { toast } from "@/hooks/use-toast";
import { buildDashboardFromLocal, formatBRL, useFazendaLocalData } from "@/lib/local-store";
import { compartilhar } from "@/lib/native";
import { cn } from "@/lib/utils";

type Periodo = "mes" | "trimestre" | "ano";

const PERIODOS: { value: Periodo; label: string }[] = [
  { value: "mes", label: "Mês" },
  { value: "trimestre", label: "Trimestre" },
  { value: "ano", label: "Ano" },
];

function monthKey(date: string) {
  return (date || "").slice(0, 7);
}

function currentMonth() {
  return new Date().toISOString().slice(0, 7);
}

export default function Relatorios() {
  const { data } = useFazendaLocalData();
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const dashboard = useMemo(() => buildDashboardFromLocal(data), [data]);

  const vendasMes = useMemo(() => data.vendas.filter((venda) => monthKey(venda.data) === currentMonth()), [data.vendas]);
  const custosMes = useMemo(() => data.custos.filter((custo) => monthKey(custo.data) === currentMonth()), [data.custos]);
  const lucroPorCabeca = dashboard.totalAnimais ? dashboard.lucroTotal / dashboard.totalAnimais : 0;
  const margem = dashboard.faturamentoTotal ? (dashboard.lucroTotal / dashboard.faturamentoTotal) * 100 : 0;

  async function exportarCsv() {
    const linhas = [
      ["Indicador", "Valor"],
      ["Periodo", periodo],
      ["Cabecas", String(dashboard.totalAnimais)],
      ["Arrobas", String(dashboard.totalArrobas)],
      ["Faturamento", String(dashboard.faturamentoTotal)],
      ["Custos", String(dashboard.custosTotal)],
      ["Lucro", String(dashboard.lucroTotal)],
      ["Peso medio", String(dashboard.mediaPeso)],
      ["Vendas registradas", String(dashboard.vendas)],
    ];
    const csv = linhas.map((linha) => linha.map((item) => `"${item.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fazenda-digital-relatorio-${periodo}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast({ title: "Relatório CSV gerado" });
  }

  async function compartilharResumo() {
    const texto = `Fazenda Digital\nFaturamento: ${formatBRL(dashboard.faturamentoTotal)}\nCustos: ${formatBRL(dashboard.custosTotal)}\nLucro: ${formatBRL(dashboard.lucroTotal)}\nCabeças: ${dashboard.totalAnimais}`;
    await compartilhar({ titulo: "Relatório Fazenda Digital", texto });
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-9 pb-7 sm:px-10" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-4xl mx-auto text-primary-foreground flex items-center justify-between gap-4">
          <div>
            <p className="text-sm opacity-80 font-medium">Indicadores consolidados</p>
            <h1 className="text-3xl font-extrabold leading-tight">Relatórios</h1>
            <p className="text-sm opacity-85 mt-1">Financeiro, rebanho e produtividade</p>
          </div>
          <button onClick={exportarCsv} className="h-12 px-4 rounded-xl bg-gold text-primary font-extrabold flex items-center gap-2 shadow-[var(--shadow-card)] active:scale-[0.98] transition">
            <Download className="w-5 h-5" /> CSV
          </button>
        </div>
      </header>

      <section className="max-w-4xl mx-auto px-4 sm:px-8 -mt-3 space-y-4">
        <div className="bg-card border border-border rounded-2xl p-2 shadow-[var(--shadow-card)] grid grid-cols-3 gap-2">
          {PERIODOS.map((item) => (
            <button
              key={item.value}
              onClick={() => setPeriodo(item.value)}
              className={cn(
                "h-10 rounded-xl text-sm font-extrabold transition-colors",
                periodo === item.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Kpi icon={<TrendingUp className="w-5 h-5" />} label="Faturamento" value={formatBRL(dashboard.faturamentoTotal)} tone="success" />
          <Kpi icon={<TrendingDown className="w-5 h-5" />} label="Custos" value={formatBRL(dashboard.custosTotal)} tone="danger" />
          <Kpi icon={<BarChart3 className="w-5 h-5" />} label="Lucro" value={formatBRL(dashboard.lucroTotal)} tone={dashboard.lucroTotal >= 0 ? "gold" : "danger"} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <SmallKpi label="Cabeças" value={dashboard.totalAnimais.toLocaleString("pt-BR")} />
          <SmallKpi label="Arrobas" value={dashboard.totalArrobas.toLocaleString("pt-BR")} />
          <SmallKpi label="Peso médio" value={`${dashboard.mediaPeso} kg`} />
          <SmallKpi label="Margem" value={`${margem.toFixed(1).replace(".", ",")}%`} />
        </div>

        <article className="bg-card border border-border rounded-2xl p-5 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="w-5 h-5 text-primary" />
            <h2 className="font-extrabold text-foreground">Resumo operacional</h2>
          </div>
          <div className="space-y-3">
            <Row label="Vendas no mês" value={`${vendasMes.length} registros`} />
            <Row label="Custos no mês" value={`${custosMes.length} registros`} />
            <Row label="Lucro por cabeça" value={formatBRL(lucroPorCabeca)} />
            <Row label="Categorias no rebanho" value={`${dashboard.composicao.length} categorias`} />
          </div>
        </article>

        <button onClick={compartilharResumo} className="w-full h-12 rounded-xl border border-primary/20 bg-primary/5 text-primary font-extrabold flex items-center justify-center gap-2 hover:bg-primary/10 transition-colors">
          <FileText className="w-5 h-5" /> Compartilhar resumo
        </button>
      </section>

      <BottomNav />
    </main>
  );
}

function Kpi({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: "success" | "danger" | "gold" }) {
  const toneClass = tone === "success" ? "bg-success/10 text-success" : tone === "danger" ? "bg-danger/10 text-danger" : "bg-gold/10 text-gold";
  return (
    <article className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] min-w-0">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${toneClass}`}>{icon}</div>
      <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wide mt-4">{label}</p>
      <p className="text-lg font-extrabold text-foreground mt-1 truncate">{value}</p>
    </article>
  );
}

function SmallKpi({ label, value }: { label: string; value: string }) {
  return (
    <article className="bg-card border border-border rounded-2xl p-4 text-center shadow-[var(--shadow-card)] min-w-0">
      <p className="text-lg font-extrabold text-primary truncate">{value}</p>
      <p className="text-[11px] text-muted-foreground font-semibold uppercase tracking-wide mt-1">{label}</p>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border last:border-b-0 pb-3 last:pb-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-extrabold text-foreground text-right">{value}</span>
    </div>
  );
}
