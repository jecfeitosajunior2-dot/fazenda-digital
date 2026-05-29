import { useMemo, useState } from "react";
import {
  Beef, CalendarDays, ChevronDown, ChevronUp, Clock, Droplets,
  MoreHorizontal, Pencil, Pill, Shield, Syringe, Trash2, Zap,
} from "lucide-react";

export interface AplicacaoCardData {
  id: string;
  produto_nome: string;
  categoria: string | null;
  data: string;
  dose_por_animal: number;
  unidade: string;
  qtd_animais: number;
  total_consumido: number;
  custo_total: number;
  custo_por_animal: number;
  carencia_dias: number;
  proxima_aplicacao: string | null;
  status: string;
  observacao: string | null;
  animais_ids: string[];
}

interface Props {
  aplicacao: AplicacaoCardData;
  brincos: string[];
  onEdit: () => void;
  onDelete: () => void;
}

const moeda = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

const formatDate = (s: string | null) =>
  s ? new Date(s + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : null;

const formatDateLong = (s: string) =>
  new Date(s + "T00:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "long", year: "numeric" });

type CatVisual = {
  accent: string;
  iconBg: string;
  iconColor: string;
  chip: string;
  Icon: typeof Syringe;
};

const CATEGORIA_VISUAL: Record<string, CatVisual> = {
  Vacina: { accent: "bg-sky-500", iconBg: "bg-sky-500/12", iconColor: "text-sky-600", chip: "bg-sky-500/10 text-sky-700 ring-sky-500/20", Icon: Syringe },
  "Vermífugo": { accent: "bg-violet-500", iconBg: "bg-violet-500/12", iconColor: "text-violet-600", chip: "bg-violet-500/10 text-violet-700 ring-violet-500/20", Icon: Pill },
  "Antibiótico": { accent: "bg-rose-500", iconBg: "bg-rose-500/12", iconColor: "text-rose-600", chip: "bg-rose-500/10 text-rose-700 ring-rose-500/20", Icon: Shield },
  Carrapaticida: { accent: "bg-orange-500", iconBg: "bg-orange-500/12", iconColor: "text-orange-600", chip: "bg-orange-500/10 text-orange-700 ring-orange-500/20", Icon: Zap },
  Suplemento: { accent: "bg-emerald-500", iconBg: "bg-emerald-500/12", iconColor: "text-emerald-600", chip: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/20", Icon: Droplets },
  Outro: { accent: "bg-slate-400", iconBg: "bg-slate-500/10", iconColor: "text-slate-600", chip: "bg-slate-500/10 text-slate-700 ring-slate-500/20", Icon: Syringe },
};

const DEFAULT_VISUAL = CATEGORIA_VISUAL.Outro;

const STATUS_STYLE: Record<string, string> = {
  Aplicado: "bg-primary/90 text-primary-foreground shadow-sm",
  Agendado: "bg-amber-100 text-amber-800 ring-1 ring-amber-200",
  "Em carência": "bg-orange-100 text-orange-800 ring-1 ring-orange-200",
  Concluído: "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200",
};

const BRINCOS_PREVIEW = 12;

export default function AplicacaoCard({ aplicacao: a, brincos, onEdit, onDelete }: Props) {
  const [brincosOpen, setBrincosOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const visual = CATEGORIA_VISUAL[a.categoria ?? ""] ?? DEFAULT_VISUAL;
  const { Icon } = visual;
  const statusClass = STATUS_STYLE[a.status] ?? "bg-muted text-muted-foreground";

  const brincosOrdenados = useMemo(
    () => [...brincos].sort((x, y) => x.localeCompare(y, "pt-BR", { numeric: true })),
    [brincos],
  );

  const brincosVisiveis = brincosOpen ? brincosOrdenados : brincosOrdenados.slice(0, BRINCOS_PREVIEW);
  const brincosRestantes = brincosOrdenados.length - BRINCOS_PREVIEW;

  const diasParaProxima = useMemo(() => {
    if (!a.proxima_aplicacao) return null;
    const diff = Math.ceil(
      (new Date(a.proxima_aplicacao + "T00:00:00").getTime() - Date.now()) / 86400000,
    );
    return diff;
  }, [a.proxima_aplicacao]);

  return (
    <article className="group relative overflow-hidden rounded-2xl bg-card ring-1 ring-border/80 shadow-[var(--shadow-card)] hover:shadow-[var(--shadow-card-hover)] transition-all duration-300">
      {/* Barra lateral por categoria */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${visual.accent}`} />

      <div className="p-4 sm:p-5 pl-5 sm:pl-6">
        {/* Cabeçalho */}
        <div className="flex items-start gap-3 sm:gap-4">
          <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${visual.iconBg} ${visual.iconColor} flex items-center justify-center shrink-0 ring-1 ring-black/[0.04]`}>
            <Icon className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={2.2} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-extrabold text-foreground tracking-tight leading-tight truncate">
                  {a.produto_nome}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {a.categoria && (
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold uppercase tracking-wide ring-1 ${visual.chip}`}>
                      {a.categoria}
                    </span>
                  )}
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${statusClass}`}>
                    {a.status}
                  </span>
                </div>
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="w-9 h-9 rounded-xl bg-muted/60 hover:bg-muted text-muted-foreground flex items-center justify-center transition"
                  aria-label="Ações"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} aria-hidden />
                    <div className="absolute right-0 top-10 z-20 min-w-[140px] rounded-xl bg-card ring-1 ring-border shadow-lg py-1 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => { setMenuOpen(false); onEdit(); }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-muted/60"
                      >
                        <Pencil className="w-4 h-4 text-primary" /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => { setMenuOpen(false); onDelete(); }}
                        className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-danger hover:bg-danger/5"
                      >
                        <Trash2 className="w-4 h-4" /> Excluir
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            <p className="mt-2 text-xs sm:text-sm text-muted-foreground flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              <span className="font-medium text-foreground/80">{formatDateLong(a.data)}</span>
            </p>
          </div>
        </div>

        {/* Métricas operacionais */}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { label: "Animais", value: String(a.qtd_animais), sub: "cab.", icon: Beef },
            { label: "Dose", value: `${a.dose_por_animal}`, sub: `${a.unidade}/cab.`, icon: Droplets },
            { label: "Consumo", value: Number(a.total_consumido ?? 0).toFixed(0), sub: a.unidade, icon: Syringe },
          ].map(({ label, value, sub, icon: MetricIcon }) => (
            <div
              key={label}
              className="rounded-xl bg-muted/35 ring-1 ring-border/50 px-2.5 py-2.5 sm:px-3 sm:py-3 text-center"
            >
              <MetricIcon className="w-3.5 h-3.5 mx-auto text-muted-foreground/70 mb-1" />
              <p className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider text-muted-foreground">{label}</p>
              <p className="text-base sm:text-lg font-extrabold text-foreground leading-none mt-0.5">{value}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{sub}</p>
            </div>
          ))}
        </div>

        {/* Faixa financeira */}
        <div
          className="mt-3 rounded-xl px-4 py-3 flex items-center justify-between gap-3 overflow-hidden relative"
          style={{ background: "var(--gradient-gold)" }}
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,rgba(255,255,255,0.25),transparent_50%)]" />
          <div className="relative min-w-0">
            <p className="text-[10px] uppercase font-bold tracking-widest text-primary/70">Investimento do manejo</p>
            <p className="text-xl sm:text-2xl font-extrabold text-primary tabular-nums">{moeda(Number(a.custo_total ?? 0))}</p>
          </div>
          <div className="relative text-right shrink-0 pl-3 border-l border-primary/20">
            <p className="text-[10px] uppercase font-bold tracking-wider text-primary/60">Por cabeça</p>
            <p className="text-lg sm:text-xl font-extrabold text-primary tabular-nums">{moeda(Number(a.custo_por_animal ?? 0))}</p>
          </div>
        </div>

        {/* Carência / próxima */}
        {(a.proxima_aplicacao || a.carencia_dias > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-primary/[0.04] ring-1 ring-primary/10 px-3 py-2.5">
            <Clock className="w-4 h-4 text-primary shrink-0" />
            {a.proxima_aplicacao && (
              <span className="text-xs sm:text-sm text-foreground">
                <strong>Próxima:</strong> {formatDate(a.proxima_aplicacao)}
                {diasParaProxima !== null && (
                  <span className={`ml-1.5 font-bold ${diasParaProxima <= 7 ? "text-amber-600" : "text-muted-foreground"}`}>
                    ({diasParaProxima > 0 ? `em ${diasParaProxima}d` : diasParaProxima === 0 ? "hoje" : "atrasada"})
                  </span>
                )}
              </span>
            )}
            {a.carencia_dias > 0 && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                Carência {a.carencia_dias}d
              </span>
            )}
          </div>
        )}

        {/* Brincos — chips expansíveis */}
        {brincosOrdenados.length > 0 && (
          <div className="mt-3 rounded-xl bg-muted/25 ring-1 ring-border/40 p-3">
            <button
              type="button"
              onClick={() => setBrincosOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <span className="text-[11px] uppercase font-extrabold tracking-wide text-muted-foreground">
                Rebanho tratado · <span className="text-primary">{brincosOrdenados.length}</span> brincos
              </span>
              {brincosRestantes > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-primary">
                  {brincosOpen ? "Recolher" : `Ver todos`}
                  {brincosOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </span>
              )}
            </button>
            <div className={`mt-2 flex flex-wrap gap-1.5 ${brincosOpen ? "max-h-48 overflow-y-auto pr-1" : ""}`}>
              {brincosVisiveis.map((b) => (
                <span
                  key={b}
                  className="inline-flex items-center px-2 py-1 rounded-lg bg-card ring-1 ring-border/60 text-[11px] sm:text-xs font-bold text-foreground tabular-nums"
                >
                  {b}
                </span>
              ))}
              {!brincosOpen && brincosRestantes > 0 && (
                <button
                  type="button"
                  onClick={() => setBrincosOpen(true)}
                  className="inline-flex items-center px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-[11px] font-extrabold hover:bg-primary/15 transition"
                >
                  +{brincosRestantes}
                </button>
              )}
            </div>
          </div>
        )}

        {a.observacao && (
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed border-l-2 border-primary/20 pl-3 italic">
            {a.observacao}
          </p>
        )}
      </div>
    </article>
  );
}
