import { Link } from "react-router-dom";
import {
  AlertTriangle,
  TrendingDown,
  Beef,
  HeartPulse,
  Syringe,
  Scale,
  ChevronRight,
  CheckCircle2,
  Bell,
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { useAvisos, type Aviso, type AvisoCategoria, type AvisoSeveridade } from "@/hooks/useAvisos";
import { cn } from "@/lib/utils";

const ICONES: Record<AvisoCategoria, typeof AlertTriangle> = {
  ganho_peso: TrendingDown,
  abate: Beef,
  reproducao: HeartPulse,
  sanitario: Syringe,
  pesagem: Scale,
  rebanho: Beef,
};

const SEV_STYLES: Record<AvisoSeveridade, { chip: string; ring: string; label: string }> = {
  alta: { chip: "bg-danger/15 text-danger", ring: "ring-danger/30", label: "Atenção" },
  media: { chip: "bg-warning/15 text-warning", ring: "ring-warning/30", label: "Importante" },
  info: { chip: "bg-primary/10 text-primary", ring: "ring-primary/20", label: "Informativo" },
};

export default function AvisosPage() {
  const { data: avisos = [], isLoading } = useAvisos();

  const altas = avisos.filter((a) => a.severidade === "alta").length;
  const medias = avisos.filter((a) => a.severidade === "media").length;
  const infos = avisos.filter((a) => a.severidade === "info").length;

  return (
    <main className="min-h-screen bg-background pb-24">
      <header
        className="px-6 pt-10 pb-8 sm:px-10"
        style={{ background: "var(--gradient-primary)" }}
      >
        <div className="max-w-3xl mx-auto text-primary-foreground">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
              <Bell className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] opacity-80 font-bold">
                Inteligência da Fazenda
              </p>
              <h1 className="text-2xl font-extrabold">Avisos</h1>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 text-xs">
            <KpiHeader label="Atenção" value={altas} tone="danger" />
            <KpiHeader label="Importantes" value={medias} tone="warning" />
            <KpiHeader label="Informativos" value={infos} tone="info" />
          </div>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 sm:px-8 pt-5 space-y-3">
        {isLoading && (
          <div className="text-center text-muted-foreground py-10 text-sm">
            Analisando dados da fazenda…
          </div>
        )}

        {!isLoading && avisos.length === 0 && (
          <div className="bg-card border border-border rounded-2xl p-8 text-center shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-success/10 text-success flex items-center justify-center mb-3">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <p className="font-extrabold text-foreground text-lg">Tudo em ordem!</p>
            <p className="text-sm text-muted-foreground mt-1">
              Nenhum aviso no momento. Continue mantendo os registros em dia.
            </p>
          </div>
        )}

        {avisos.map((a) => (
          <AvisoCard key={a.id} aviso={a} />
        ))}

        {!isLoading && avisos.length > 0 && (
          <p className="text-center text-[11px] text-muted-foreground pt-3">
            Os avisos são atualizados automaticamente a partir dos seus registros.
          </p>
        )}
      </div>

      <BottomNav />
    </main>
  );
}

function KpiHeader({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "danger" | "warning" | "info";
}) {
  const map = {
    danger: "bg-danger/20",
    warning: "bg-warning/20",
    info: "bg-white/10",
  } as const;
  return (
    <div className={cn("rounded-xl p-3 backdrop-blur", map[tone])}>
      <p className="text-[10px] uppercase tracking-wider opacity-90 font-bold">{label}</p>
      <p className="text-2xl font-extrabold tabular-nums leading-none mt-1">{value}</p>
    </div>
  );
}

function AvisoCard({ aviso }: { aviso: Aviso }) {
  const Icon = ICONES[aviso.categoria] ?? AlertTriangle;
  const sev = SEV_STYLES[aviso.severidade];

  const Wrapper: any = aviso.acaoTo ? Link : "div";
  const wrapperProps = aviso.acaoTo ? { to: aviso.acaoTo } : {};

  return (
    <Wrapper
      {...wrapperProps}
      className={cn(
        "block bg-card border border-border rounded-2xl p-4 shadow-sm hover:shadow-md transition-shadow",
        "ring-1",
        sev.ring,
      )}
    >
      <div className="flex items-start gap-3">
        <div className={cn("w-11 h-11 rounded-xl flex items-center justify-center shrink-0", sev.chip)}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={cn("text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full", sev.chip)}>
              {sev.label}
            </span>
          </div>
          <p className="font-extrabold text-foreground mt-1.5 leading-tight">{aviso.titulo}</p>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{aviso.descricao}</p>
          {aviso.acaoTo && (
            <div className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-primary">
              {aviso.acaoLabel || "Ver detalhes"} <ChevronRight className="w-3.5 h-3.5" />
            </div>
          )}
        </div>
      </div>
    </Wrapper>
  );
}
