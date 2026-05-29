import { Link } from "react-router-dom";
import { ArrowLeft, Tag, Scale, Syringe, AlertTriangle, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import BottomNav from "@/components/BottomNav";
import { useLeiturasHoje } from "@/hooks/useRfidLeituras";

const ICONS: Record<string, React.ElementType> = {
  leitura: Tag,
  peso: Scale,
  vacina: Syringe,
  ocorrencia: AlertTriangle,
};

const TONES: Record<string, string> = {
  leitura: "bg-primary/10 text-primary",
  peso: "bg-secondary-brand/10 text-secondary-brand",
  vacina: "bg-success/10 text-success",
  ocorrencia: "bg-gold/10 text-gold",
};

export default function RfidHistorico() {
  const { data, isLoading, refetch, isFetching } = useLeiturasHoje();

  return (
    <main className="min-h-screen bg-background pb-28">
      <header className="px-4 sm:px-8 pt-6 pb-6" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-3xl mx-auto text-primary-foreground flex items-center gap-3">
          <Link to="/rfid/leitura" aria-label="Voltar" className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs opacity-80">RFID</p>
            <h1 className="text-2xl font-extrabold leading-tight">Histórico do dia</h1>
          </div>
          <button
            onClick={() => refetch()}
            className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center"
            aria-label="Recarregar"
          >
            <RefreshCw className={`w-5 h-5 ${isFetching ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 sm:px-8 pt-4 space-y-2">
        {isLoading && <Card className="p-4 text-sm text-muted-foreground">Carregando...</Card>}
        {!isLoading && (data?.length ?? 0) === 0 && (
          <Card className="p-8 text-center">
            <Tag className="w-10 h-10 mx-auto text-muted-foreground/40 mb-2" />
            <p className="font-bold">Nenhuma leitura hoje</p>
            <p className="text-xs text-muted-foreground mt-1">Conecte o bastão e comece a ler brincos no pasto.</p>
          </Card>
        )}
        {data?.map((l) => {
          const Icon = ICONS[l.tipo_acao] ?? Tag;
          const tone = TONES[l.tipo_acao] ?? TONES.leitura;
          const dados = (l.dados_json as Record<string, unknown>) ?? {};
          const detalhe =
            l.tipo_acao === "peso" ? `${dados.peso ?? "?"} kg`
              : l.tipo_acao === "vacina" ? String(dados.vacina ?? "")
              : l.tipo_acao === "ocorrencia" ? String(dados.observacao ?? "")
              : "Leitura registrada";
          return (
            <Card key={l.id} className="p-3 flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm truncate">{l.rfid_brinco}</p>
                <p className="text-xs text-muted-foreground truncate">{detalhe}</p>
              </div>
              <div className="text-right">
                <Badge variant="outline" className="text-[10px]">{l.tipo_acao}</Badge>
                <p className="text-[10px] text-muted-foreground mt-1">
                  {new Date(l.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </Card>
          );
        })}
      </div>

      <BottomNav />
    </main>
  );
}
