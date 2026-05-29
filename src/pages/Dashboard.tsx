import { useNavigate } from "react-router-dom";
import {
  TrendingUp, TrendingDown, Star, Plus, DollarSign, Receipt,
  Zap, BarChart3, PieChart, Wallet, Dumbbell,
  Leaf, Calculator, FileBarChart, Truck, ShieldPlus, Fence,
  Dna, RadioTower, Cpu, ScanEye, MoreHorizontal, Syringe, Scale,
} from "lucide-react";
import { HerdGridIcon, BullIcon } from "@/components/icons/CattleIcons";
import { PieChart as RPieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import PatrimonioCard from "@/components/PatrimonioCard";
import cabecaBoi from "@/assets/cabeca-boi.png";
import BottomNav from "@/components/BottomNav";
import { LoadingState, ErrorState } from "@/components/States";
import { useDashboard } from "@/hooks/useDashboard";
import { useFazendaLocalData } from "@/lib/local-store";
import type { DashboardData } from "@/types/app-router";
import { CentroNotificacoes } from "@/components/CentroNotificacoes";
import { AlertasCard, AtividadeCard } from "@/components/AtividadeFazenda";
import { isRouteFeatureEnabled } from "@/config/features";

const fmtBRL = (n: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtInt = (n: number) => Math.round(n).toLocaleString("pt-BR");

export default function Dashboard() {
  const navigate = useNavigate();
  const { data, isLoading, error, refetch, isFetching } = useDashboard();
  const { dashboard: localDashboard } = useFazendaLocalData();
  const dashboardData = data ?? localDashboard;

  return (
    <main className="min-h-screen bg-[#F2F2F2] pb-28 text-[#1A1A1A]">
      {/* HERO */}
      <header className="relative bg-[#1B4332] text-white px-5 sm:px-8 pt-7 pb-24 rounded-b-[8px]">
        <div className="max-w-6xl mx-auto flex items-start justify-between gap-4">
          <div>
            <p className="text-[13px] font-normal text-white/85">Bem-vindo ao</p>
            <h1 className="mt-0.5 text-[28px] sm:text-[32px] font-extrabold leading-tight">
              Fazenda Digital
            </h1>
            <p className="mt-1 text-[13px] font-bold text-[#C9A227]">
              Gestão Pecuária Inteligente
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-white [&_button]:text-white [&_button:hover]:bg-white/10">
              <CentroNotificacoes />
            </div>
            <div className="w-12 h-12 rounded-full bg-white/10 ring-1 ring-white/15 flex items-center justify-center text-[#C9A227]">
              <Leaf className="w-5 h-5" strokeWidth={2.2} />
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-8 -mt-14 relative z-10 space-y-6">
        {/* KPIs grandes */}
        <section className="grid grid-cols-2 gap-3 sm:gap-5 lg:gap-6">
          <KpiCard
            tone="medium"
            icon={<img src={cabecaBoi} alt="" className="w-10 h-10 sm:w-12 sm:h-12 object-contain" />}
            value={dashboardData.totalAnimais}
            label="Cabeças"
          />
          <KpiCard
            tone="medium"
            icon={<Scale className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={1.8} />}
            value={dashboardData.totalArrobas}
            label="Arrobas"
          />
        </section>

        {isLoading && !data ? (
          <LoadingState label="Carregando..." />
        ) : error ? (
          <ErrorState
            message={error instanceof Error ? error.message : "Erro"}
            onRetry={() => refetch()}
          />
        ) : (
          <Conteudo data={dashboardData} navigate={navigate} fetching={isFetching} />
        )}
      </div>

      <BottomNav />
    </main>
  );
}

function Conteudo({
  data, navigate, fetching,
}: { data: DashboardData; navigate: (to: string) => void; fetching: boolean }) {
  const arrobaCab = data.totalAnimais > 0 ? data.totalArrobas / data.totalAnimais : 0;
  return (
    <>
      {/*
        HIERARQUIA DE TELA — pensada para o pecuarista no curral:
        topo = ação rápida (polegar); meio = alertas prioritários;
        rodapé = visão macro/financeira consultada raramente.
      */}

      {/* 1. AÇÕES RÁPIDAS — polegar fácil, lançamento imediato */}
      <section>
        <SectionTitle icon={<Zap className="w-4 h-4 text-[#1B4332]" />}>
          Ações Rápidas
        </SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          <AcaoBig
            gradient="from-[#1B4332] to-[#0D2818]"
            icon={<Plus className="w-5 h-5" strokeWidth={2.4} />}
            label="Animal"
            onClick={() => navigate("/rebanho")}
          />
          <AcaoBig
            gradient="from-[#40916C] to-[#2D6A4F]"
            icon={<DollarSign className="w-5 h-5" strokeWidth={2.4} />}
            label="Venda"
            onClick={() => navigate("/vendas")}
          />
          <AcaoBig
            gradient="from-[#D4A24A] to-[#C9A227]"
            icon={<Receipt className="w-5 h-5" strokeWidth={2.4} />}
            label="Custo"
            onClick={() => navigate("/custos")}
          />
        </div>
      </section>

      {/* 2. ALERTAS EM TEMPO REAL — prioridade de decisão */}
      <AlertasCard />

      {/* 3. ATIVIDADE DA FAZENDA — feed do que aconteceu agora/hoje */}
      <section className="pt-2">
        <AtividadeCard />
      </section>


      {/* FERRAMENTAS DA FAZENDA */}
      <section>
        <h2 className="text-[11px] uppercase tracking-[0.22em] font-extrabold text-[#1B4332]/55 mb-3">
          Ferramentas da Fazenda
        </h2>
        <div
          className="rounded-2xl p-4 sm:p-5"
          style={{
            background:
              "linear-gradient(155deg, #0D2818 0%, #14361F 60%, #1B4332 100%)",
          }}
        >
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2.5 sm:gap-3">
            {[
              { to: "/rebanho", icon: HerdGridIcon, label: "Rebanho" },
              { to: "/peso", icon: Dumbbell, label: "Pesagens" },
              { to: "/curral", icon: Fence, label: "Currais" },
              { to: "/sanitario", icon: ShieldPlus, label: "Sanitário" },
              { to: "/reproducao", icon: Dna, label: "Reprodução" },
              { to: "/manejo-reprodutivo", icon: Syringe, label: "Manejo Repr." },
              { to: "/gta", icon: Truck, label: "GTA" },
              { to: "/calculadora", icon: Calculator, label: "Calc." },
              { to: "/rfid/leitura", icon: RadioTower, label: "RFID" },
              { to: "/relatorios", icon: FileBarChart, label: "Relatórios" },
              { to: "/curral-ia", icon: Cpu, label: "Curral IA" },
              { to: "/peso-ia", icon: ScanEye, label: "Peso IA" },
              { to: "/menu", icon: MoreHorizontal, label: "Mais" },
            ]
              .filter(({ to }) => isRouteFeatureEnabled(to))
              .map(({ to, icon: Icon, label }) => (
              <button
                key={to}
                onClick={() => navigate(to)}
                className="group bg-white/[0.04] hover:bg-white/[0.10] ring-1 ring-white/10 rounded-xl px-2 py-3 flex flex-col items-center gap-2 min-h-[78px] transition-colors"
              >
                <span className="w-9 h-9 rounded-lg bg-[#C9A227]/15 text-[#C9A227] flex items-center justify-center group-hover:bg-[#C9A227] group-hover:text-[#0D2818] transition-colors">
                  <Icon className="w-[18px] h-[18px]" strokeWidth={2} />
                </span>
                <span className="text-[10.5px] font-bold text-white/90 text-center leading-tight">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 6. RESUMO FINANCEIRO — visão de gestão, recuado pro rodapé */}
      <section>
        <SectionTitle icon={<Wallet className="w-4 h-4 text-[#1B4332]" />}>
          Resumo Financeiro
        </SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FinanceCard
            icon={<TrendingUp className="w-5 h-5" />}
            chipBg="bg-[#E8F5EE]" chipColor="text-[#2D6A4F]"
            label="Faturamento"
            value={`R$ ${fmtBRL(data.faturamentoTotal)}`}
            valueColor="text-[#2D6A4F]"
          />
          <FinanceCard
            icon={<TrendingDown className="w-5 h-5" />}
            chipBg="bg-[#FCE7E7]" chipColor="text-[#DC2626]"
            label="Custos"
            value={`R$ ${fmtBRL(data.custosTotal)}`}
            valueColor="text-[#DC2626]"
          />
          <FinanceCard
            icon={<Star className="w-5 h-5" fill="currentColor" />}
            chipBg="bg-[#FBF1D3]" chipColor="text-[#C9A227]"
            label="Lucro"
            value={`R$ ${fmtBRL(data.lucroTotal)}`}
            valueColor="text-[#C9A227]"
          />
        </div>
      </section>

      {/* 7. PATRIMÔNIO EM GADO — visão macro */}
      <PatrimonioCard
        totalArrobas={data.totalArrobas}
        totalAnimais={data.totalAnimais}
        pesoMedio={data.mediaPeso}
      />

      {/* 8. COMPOSIÇÃO — relatório, consultado raramente */}
      <section>
        <SectionTitle icon={<PieChart className="w-4 h-4 text-[#1B4332]" />}>
          Composição do Rebanho
        </SectionTitle>
        <div className="bg-white rounded-2xl p-4 sm:p-5 min-h-[200px]">
          {data.composicao && data.composicao.length > 0 ? (
            <ComposicaoPizza data={data.composicao} />
          ) : (
            <div className="min-h-[160px] flex items-center justify-center text-[13px] text-[#6B7280]">
              Sem dados para exibir
            </div>
          )}
        </div>
      </section>

      {fetching && (
        <p className="text-center text-[10.5px] pt-1 text-[#1B4332]/45 uppercase tracking-[0.2em] font-bold">
          Sincronizando…
        </p>
      )}

    </>
  );
}

/* ─────────── COMPONENTES ─────────── */

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[15px] font-bold text-[#1A1A1A] mb-3">
      {icon}
      <span>{children}</span>
    </h2>
  );
}

function KpiCard({
  tone, icon, value, label,
}: { tone: "dark" | "medium"; icon: React.ReactNode; value: number; label: string }) {
  const bg = tone === "dark" ? "#1B4332" : "#40916C";
  return (
    <article
      className="relative overflow-hidden text-white rounded-2xl px-4 py-5 sm:px-6 sm:py-7 min-h-[140px] sm:min-h-[168px] lg:min-h-[180px] flex flex-col items-center justify-center gap-2 sm:gap-3 ring-1 ring-white/15 shadow-[0_12px_30px_-14px_rgba(13,40,24,0.55)] transition-transform duration-200 hover:-translate-y-0.5 focus-within:ring-2 focus-within:ring-[#FFD96B]"
      style={{ backgroundColor: bg }}
      role="group"
      aria-label={`${label}: ${fmtInt(value)}`}
    >
      {/* borda dourada vertical à esquerda — espessura e raio fixos em todos os breakpoints */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 bottom-0 w-[6px] rounded-l-2xl"
        style={{ background: "linear-gradient(180deg, #FFD96B 0%, #C9A227 50%, #8C5E1F 100%)" }}
      />

      {/* ícone 3D: pastilha verde-clara com bisel, highlight superior e sombra interna */}
      <span
        className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-white overflow-hidden"
        style={{
          background:
            "linear-gradient(160deg, #74C69D 0%, #52B788 45%, #2D6A4F 100%)",
          boxShadow:
            "inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -3px 6px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(255,255,255,0.12), 0 6px 14px rgba(13,40,24,0.35)",
        }}
      >
        {/* highlight superior brilhante */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-2 top-1 h-1/3 rounded-t-xl opacity-70"
          style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.55), transparent)" }}
        />
        {/* sombra inferior interna para reforçar profundidade */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 opacity-50"
          style={{ background: "linear-gradient(0deg, rgba(0,0,0,0.35), transparent)" }}
        />
        <span className="relative drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)]">{icon}</span>
      </span>

      <p className="relative text-[30px] sm:text-[38px] lg:text-[44px] font-extrabold leading-none tabular-nums tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
        {fmtInt(value)}
      </p>
      <p className="relative text-[10.5px] sm:text-[11.5px] font-extrabold uppercase tracking-[0.22em] text-[#FFE08A] drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]">
        {label}
      </p>
    </article>
  );
}

function FinanceCard({
  icon, chipBg, chipColor, label, value, valueColor,
}: {
  icon: React.ReactNode; chipBg: string; chipColor: string;
  label: string; value: string; valueColor: string;
}) {
  return (
    <article className="bg-white rounded-2xl p-4 flex items-center gap-3 min-h-[78px]">
      <span className={`w-11 h-11 rounded-xl ${chipBg} ${chipColor} flex items-center justify-center shrink-0`}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[12px] text-[#6B7280]">{label}</p>
        <p className={`text-[18px] font-extrabold tabular-nums leading-tight ${valueColor}`}>
          {value}
        </p>
      </div>
    </article>
  );
}

function IndicadorCard({ valor, label }: { valor: string; label: string }) {
  return (
    <article className="bg-white rounded-2xl p-4 min-h-[78px] flex flex-col items-center justify-center gap-1">
      <p className="text-[18px] sm:text-[20px] font-extrabold text-[#1B4332] tabular-nums leading-none">
        {valor}
      </p>
      <p className="text-[11px] text-[#6B7280] mt-1">{label}</p>
    </article>
  );
}

function AcaoBig({
  gradient, icon, label, onClick,
}: { gradient: string; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`relative overflow-hidden text-white rounded-2xl px-2 py-3 flex flex-col items-center justify-center gap-1.5 min-h-[76px] active:scale-[0.96] transition-all shadow-[0_6px_18px_-8px_rgba(0,0,0,0.35)] ring-1 ring-white/15 bg-gradient-to-br ${gradient}`}
    >
      <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">{icon}</span>
      <span className="text-[12px] sm:text-[13px] font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] leading-tight">{label}</span>
    </button>
  );
}

function ComposicaoBars({
  data,
}: { data: { label: string; value: number; color?: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  return (
    <div className="w-full space-y-3">
      {data.map((c, i) => {
        const pct = (c.value / total) * 100;
        return (
          <div key={`${c.label}-${i}`}>
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[13px] font-bold text-[#1A1A1A]">{c.label}</span>
              <span className="tabular-nums text-[12px] text-[#6B7280]">
                <span className="font-bold text-[#1B4332]">{fmtInt(c.value)}</span>
                <span className="ml-2 text-[10.5px]">{pct.toFixed(1).replace(".", ",")}%</span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#F2EEE2] overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, background: c.color || `hsl(150 ${50 - i * 8}% ${22 + i * 6}%)` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const PIE_COLORS = [
  "#1B4332", "#2D6A4F", "#40916C", "#52B788", "#74C69D",
  "#C9A227", "#D4A24A", "#E9B14B", "#B07B2A", "#8C5E1F",
  "#0D2818", "#14361F",
];

function ComposicaoPizza({
  data,
}: { data: { label: string; value: number; color?: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const enriched = data.map((d, i) => ({ ...d, color: d.color || PIE_COLORS[i % PIE_COLORS.length] }));
  return (
    <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
      <div className="relative h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <RPieChart>
            <Pie
              data={enriched}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={85}
              paddingAngle={2}
              stroke="#fff"
              strokeWidth={2}
            >
              {enriched.map((c, i) => (
                <Cell key={`${c.label}-${i}`} fill={c.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(v: number, _n, p) => [
                `${fmtInt(v)} (${((v / total) * 100).toFixed(1).replace(".", ",")}%)`,
                p?.payload?.label as string,
              ]}
              contentStyle={{ borderRadius: 10, border: "1px solid #E5E7EB", fontSize: 12 }}
            />
          </RPieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <p className="text-[20px] font-extrabold text-[#1B4332] leading-none tabular-nums">
            {fmtInt(total)}
          </p>
          <p className="text-[10px] uppercase tracking-wider text-[#6B7280] mt-0.5">cabeças</p>
        </div>
      </div>
      <ul className="space-y-1.5 max-h-[220px] overflow-auto pr-1">
        {enriched
          .slice()
          .sort((a, b) => b.value - a.value)
          .map((c, i) => {
            const pct = (c.value / total) * 100;
            return (
              <li key={`${c.label}-${i}`} className="flex items-center gap-2 text-[12.5px]">
                <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: c.color }} />
                <span className="font-bold text-[#1A1A1A] flex-1 truncate">{c.label}</span>
                <span className="tabular-nums text-[#1B4332] font-bold">{fmtInt(c.value)}</span>
                <span className="tabular-nums text-[10.5px] text-[#6B7280] w-12 text-right">
                  {pct.toFixed(1).replace(".", ",")}%
                </span>
              </li>
            );
          })}
      </ul>
    </div>
  );
}

