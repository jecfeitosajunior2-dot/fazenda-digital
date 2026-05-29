import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  Scale,
  DollarSign,
  PlusCircle,
  AlertTriangle,
  FileBarChart,
  Activity,
  ShieldCheck,
  Info,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { useAvisos, type Aviso } from "@/hooks/useAvisos";

type Item = {
  id: string;
  kind: "pesagem" | "venda" | "animal" | "alerta" | "relatorio";
  title: string;
  subtitle: string;
  ts: string; // ISO
  to?: string;
};

const fmtRel = (iso: string) => {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 45) return "agora";
  if (d < 3600) return `${Math.floor(d / 60)} min`;
  if (d < 86400) return `há ${Math.floor(d / 3600)}h`;
  if (d < 86400 * 7) return `há ${Math.floor(d / 86400)}d`;
  return new Date(iso).toLocaleDateString("pt-BR");
};

const kindConfig: Record<Item["kind"], { Icon: typeof Scale; ring: string; tone: string }> = {
  pesagem:   { Icon: Scale,        ring: "ring-[#1B4332]/10",  tone: "text-[#1B4332]" },
  venda:     { Icon: DollarSign,   ring: "ring-[#2D6A4F]/10",  tone: "text-[#2D6A4F]" },
  animal:    { Icon: PlusCircle,   ring: "ring-[#40916C]/10",  tone: "text-[#40916C]" },
  alerta:    { Icon: AlertTriangle,ring: "ring-[#C9A227]/15",  tone: "text-[#C9A227]" },
  relatorio: { Icon: FileBarChart, ring: "ring-[#1B4332]/10",  tone: "text-[#1B4332]" },
};

/**
 * Componente legado — renderiza alertas e atividade no mesmo bloco.
 * Mantido para chamadas antigas; o Dashboard usa AlertasCard e AtividadeCard
 * separadamente para poder reordená-los na hierarquia da tela.
 */
export default function AtividadeFazenda() {
  return (
    <div className="space-y-5">
      <AlertasCard />
      <AtividadeCard />
    </div>
  );
}

// ============================================================
// CARD 1 — Alertas em tempo real (topo da tela)
// ============================================================
export function AlertasCard() {
  const navigate = useNavigate();
  const { data: avisosData, isLoading: loadingAvisos } = useAvisos();
  const alertas = (avisosData ?? []).slice(0, 6);

  return (
    <section
      aria-label="Alertas em tempo real"
      className="relative rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#FFF7E6] via-[#FFF1D6] to-[#FBE6BE] ring-1 ring-[#C9A227]/30 shadow-[0_8px_24px_-14px_rgba(201,162,39,0.45)] overflow-hidden"
    >
      <span
        aria-hidden
        className="absolute left-0 top-0 bottom-0 w-[3px] bg-gradient-to-b from-[#E0B341] via-[#C9A227] to-[#8C5E1F]"
      />
      <div className="flex items-end justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-[#C9A227]/15 ring-1 ring-[#C9A227]/30 flex items-center justify-center">
            <AlertTriangle className="w-[18px] h-[18px] text-[#8C5E1F]" strokeWidth={2.2} />
          </span>
          <div>
            <h2 className="text-[15px] sm:text-[16px] font-bold text-[#0D2818] tracking-tight leading-tight">
              Alertas em tempo real
            </h2>
            <p className="text-[11.5px] text-[#6B5A2E] leading-snug">
              Riscos e ocorrências que pedem ação agora.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 shrink-0 pl-3">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#DC2626] opacity-70 animate-ping" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#DC2626]" />
          </span>
          <span className="text-[10px] uppercase tracking-[0.18em] font-bold text-[#8C5E1F]">
            {alertas.length > 0 ? `${alertas.length} ativo${alertas.length > 1 ? "s" : ""}` : "monitorando"}
          </span>
        </span>
      </div>

      <ol className="space-y-1">
        {loadingAvisos && !avisosData ? (
          <SkeletonFeed />
        ) : alertas.length === 0 ? (
          <li className="py-6 flex items-center gap-3 text-[12.5px] text-[#6B5A2E]">
            <span className="w-8 h-8 rounded-full bg-white/60 ring-1 ring-[#C9A227]/25 flex items-center justify-center">
              <ShieldCheck className="w-[15px] h-[15px] text-[#2D6A4F]" strokeWidth={2} />
            </span>
            <div>
              <p className="font-semibold text-[#0D2818] text-[13px]">Nenhum alerta no momento</p>
              <p className="text-[11.5px] text-[#6B5A2E]">A IA segue monitorando a fazenda continuamente.</p>
            </div>
          </li>
        ) : (
          alertas.map((it, i) => (
            <AlertRow key={it.id} aviso={it} index={i} onClick={() => it.acaoTo && navigate(it.acaoTo)} />
          ))
        )}
      </ol>
    </section>
  );
}

// ============================================================
// CARD 2 — Atividade da Fazenda (feed passivo, mais abaixo)
// ============================================================
export function AtividadeCard() {
  const navigate = useNavigate();
  const { data: fazenda } = useFazendaAtual();
  const fazendaId = fazenda?.id ?? null;

  const { data, isLoading } = useQuery({
    queryKey: ["atividade-fazenda", fazendaId],
    enabled: !!fazendaId,
    staleTime: 20_000,
    refetchInterval: 30_000,
    queryFn: async (): Promise<Item[]> => {
      if (!fazendaId) return [];
      const [pesRes, vendaRes, aniRes] = await Promise.all([
        supabase
          .from("pesagens")
          .select("id, peso, created_at, animal:animais(brinco)")
          .eq("fazenda_id", fazendaId)
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("vendas")
          .select("id, qtd_cabecas, valor_total, created_at, comprador")
          .eq("fazenda_id", fazendaId)
          .order("created_at", { ascending: false })
          .limit(3),
        supabase
          .from("animais")
          .select("id, brinco, created_at")
          .eq("fazenda_id", fazendaId)
          .order("created_at", { ascending: false })
          .limit(3),
      ]);

      const items: Item[] = [];

      for (const p of (pesRes.data ?? []) as any[]) {
        const brinco = p.animal?.brinco ? `#${p.animal.brinco}` : "animal";
        items.push({
          id: `pes-${p.id}`,
          kind: "pesagem",
          title: "Pesagem registrada",
          subtitle: `${brinco} • ${Number(p.peso).toLocaleString("pt-BR")} kg`,
          ts: p.created_at,
          to: "/peso",
        });
      }
      for (const v of (vendaRes.data ?? []) as any[]) {
        items.push({
          id: `ven-${v.id}`,
          kind: "venda",
          title: "Venda concluída",
          subtitle: `${v.qtd_cabecas} animais • R$ ${Number(v.valor_total).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          ts: v.created_at,
          to: "/vendas",
        });
      }
      for (const a of (aniRes.data ?? []) as any[]) {
        items.push({
          id: `ani-${a.id}`,
          kind: "animal",
          title: "Novo animal sincronizado",
          subtitle: a.brinco ? `Brinco #${a.brinco}` : "Cadastro adicionado",
          ts: a.created_at,
          to: "/rebanho",
        });
      }

      return items
        .sort((a, b) => +new Date(b.ts) - +new Date(a.ts))
        .slice(0, 6);
    },
  });

  const atividades = data ?? [];

  return (
    <section aria-label="Atividade da Fazenda">
      <div className="flex items-end justify-between mb-3">
        <div>
          <h2 className="text-[17px] sm:text-[18px] font-bold text-[#0D2818] tracking-tight">
            Atividade da Fazenda
          </h2>
          <p className="text-[12.5px] text-[#6B7280] mt-0.5 leading-snug">
            Cada pesagem, venda e sincronização aparece aqui em tempo real.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 pl-3">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-[#2D6A4F] opacity-60 animate-ping" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#2D6A4F]" />
          </span>
          <span className="text-[10px] uppercase tracking-[0.18em] font-semibold text-[#2D6A4F]">
            ao vivo
          </span>
        </div>
      </div>

      <ol className="space-y-1">
        {isLoading && !data ? (
          <SkeletonFeed />
        ) : atividades.length === 0 ? (
          <EmptyState />
        ) : (
          atividades.map((it, i) => (
            <Row key={it.id} item={it} index={i} onClick={() => it.to && navigate(it.to)} />
          ))
        )}
      </ol>
    </section>
  );
}

function AlertRow({ aviso, index, onClick }: { aviso: Aviso; index: number; onClick: () => void }) {
  const sev = aviso.severidade;
  const isInfo = sev === "info";
  const isHigh = sev === "alta";
  const palette = isInfo
    ? { bg: "bg-[#E8F1EC]", ring: "ring-[#2D6A4F]/25", icon: "text-[#2D6A4F]", label: "INFORMATIVO", labelBg: "bg-[#2D6A4F]/12 text-[#1B4332]" }
    : isHigh
    ? { bg: "bg-[#FCE7E7]", ring: "ring-[#DC2626]/25", icon: "text-[#DC2626]", label: "ATENÇÃO", labelBg: "bg-[#DC2626]/12 text-[#991B1B]" }
    : { bg: "bg-[#FEF3C7]", ring: "ring-[#C9A227]/30", icon: "text-[#8C5E1F]", label: "IMPORTANTE", labelBg: "bg-[#C9A227]/15 text-[#8C5E1F]" };
  const IconCmp = isInfo ? Info : AlertTriangle;

  return (
    <li
      style={{ animationDelay: `${index * 60}ms`, animationFillMode: "both" }}
      className="animate-fade-in"
    >
      <button
        onClick={onClick}
        className="group w-full text-left flex items-start gap-3 py-2.5 px-2.5 rounded-xl bg-white/55 hover:bg-white/85 ring-1 ring-[#C9A227]/20 transition-all"
      >
        <span className={`w-9 h-9 rounded-full ${palette.bg} ring-1 ${palette.ring} flex items-center justify-center shrink-0 transition-transform group-hover:scale-[1.04] mt-0.5`}>
          <IconCmp className={`w-[16px] h-[16px] ${palette.icon}`} strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`text-[9.5px] font-bold tracking-[0.14em] px-1.5 py-0.5 rounded ${palette.labelBg}`}>
              {palette.label}
            </span>
          </div>
          <p className="text-[13.5px] font-bold text-[#0D2818] leading-tight mt-1">
            {aviso.titulo}
          </p>
          {aviso.descricao && (
            <p className="text-[12px] text-[#6B5A2E] mt-0.5 line-clamp-2">{aviso.descricao}</p>
          )}
        </div>
      </button>
    </li>
  );
}

function Row({ item, index, onClick }: { item: Item; index: number; onClick: () => void }) {
  const { Icon, ring, tone } = kindConfig[item.kind];
  return (
    <li
      style={{ animationDelay: `${index * 60}ms`, animationFillMode: "both" }}
      className="animate-fade-in"
    >
      <button
        onClick={onClick}
        className="group w-full text-left flex items-center gap-3.5 py-3 px-1 rounded-xl transition-colors hover:bg-[#0D2818]/[0.025] focus:outline-none focus-visible:bg-[#0D2818]/[0.04]"
      >
        <span
          className={`w-9 h-9 rounded-full bg-white ring-1 ${ring} flex items-center justify-center shrink-0 transition-transform group-hover:scale-[1.04]`}
        >
          <Icon className={`w-[16px] h-[16px] ${tone}`} strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-[#0D2818] leading-tight truncate">
            {item.title}
          </p>
          {item.subtitle && (
            <p className="text-[12px] text-[#6B7280] mt-0.5 truncate">{item.subtitle}</p>
          )}
        </div>
        <span className="text-[11px] tabular-nums text-[#9CA3AF] font-medium pl-2 shrink-0">
          {fmtRel(item.ts)}
        </span>
      </button>
      {/* divisor sutil */}
      <span aria-hidden className="block h-px bg-[#0D2818]/[0.05] mx-1" />
    </li>
  );
}

function SkeletonFeed() {
  return (
    <>
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex items-center gap-3.5 py-3 px-1">
          <span className="w-9 h-9 rounded-full bg-[#0D2818]/[0.06] animate-pulse shrink-0" />
          <div className="flex-1 space-y-2">
            <span className="block h-3 w-1/2 rounded bg-[#0D2818]/[0.07] animate-pulse" />
            <span className="block h-2.5 w-3/4 rounded bg-[#0D2818]/[0.05] animate-pulse" />
          </div>
          <span className="h-2.5 w-8 rounded bg-[#0D2818]/[0.05] animate-pulse" />
        </li>
      ))}
    </>
  );
}

function EmptyState() {
  return (
    <li className="py-10 flex flex-col items-center justify-center text-center gap-3">
      <span className="w-11 h-11 rounded-full bg-[#0D2818]/[0.04] flex items-center justify-center">
        <Activity className="w-5 h-5 text-[#1B4332]/60" strokeWidth={1.8} />
      </span>
      <div>
        <p className="text-[13.5px] font-semibold text-[#0D2818]">
          Aguardando novas movimentações da fazenda
        </p>
        <p className="text-[12px] text-[#6B7280] mt-0.5">
          Pesagens, vendas e sincronizações aparecerão aqui automaticamente.
        </p>
      </div>
    </li>
  );
}
