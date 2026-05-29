import { useMemo, useState } from "react";
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock, Syringe,
} from "lucide-react";
import { moedaSanitario } from "@/lib/sanitario-utils";

interface AplicacaoCal {
  id: string;
  produto_nome: string;
  categoria: string | null;
  data: string;
  qtd_animais: number;
  custo_total: number;
  proxima_aplicacao: string | null;
  status: string;
}

interface Props {
  aplicacoes: AplicacaoCal[];
  onSelectDia?: (data: string) => void;
}

const DIAS_SEM = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const CATEGORIA_COR: Record<string, string> = {
  Vacina: "bg-sky-500",
  "Vermífugo": "bg-violet-500",
  "Antibiótico": "bg-rose-500",
  Carrapaticida: "bg-orange-500",
  Suplemento: "bg-emerald-500",
  Outro: "bg-slate-400",
};

function chaveDia(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function CalendarioSanitario({ aplicacoes, onSelectDia }: Props) {
  const hoje = new Date();
  const [mesRef, setMesRef] = useState(() => new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  const [diaSelecionado, setDiaSelecionado] = useState<string | null>(chaveDia(hoje));

  const eventosPorDia = useMemo(() => {
    const mapa = new Map<string, { aplicadas: AplicacaoCal[]; agendadas: AplicacaoCal[] }>();

    const add = (data: string, tipo: "aplicadas" | "agendadas", a: AplicacaoCal) => {
      const atual = mapa.get(data) ?? { aplicadas: [], agendadas: [] };
      atual[tipo].push(a);
      mapa.set(data, atual);
    };

    for (const a of aplicacoes) {
      add(a.data, "aplicadas", a);
      if (a.proxima_aplicacao && a.proxima_aplicacao !== a.data) {
        add(a.proxima_aplicacao, "agendadas", a);
      }
    }
    return mapa;
  }, [aplicacoes]);

  const diasDoMes = useMemo(() => {
    const ano = mesRef.getFullYear();
    const mes = mesRef.getMonth();
    const primeiro = new Date(ano, mes, 1);
    const ultimo = new Date(ano, mes + 1, 0);
    const inicioSemana = primeiro.getDay();
    const totalDias = ultimo.getDate();

    const celulas: (Date | null)[] = [];
    for (let i = 0; i < inicioSemana; i++) celulas.push(null);
    for (let d = 1; d <= totalDias; d++) celulas.push(new Date(ano, mes, d));
    while (celulas.length % 7 !== 0) celulas.push(null);
    return celulas;
  }, [mesRef]);

  const tituloMes = mesRef.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  const proximasSemana = useMemo(() => {
    const hojeStr = chaveDia(hoje);
    const limite = new Date(hoje);
    limite.setDate(limite.getDate() + 14);
    const limiteStr = chaveDia(limite);

    const agendamentos: { data: string; a: AplicacaoCal }[] = [];
    for (const a of aplicacoes) {
      if (a.proxima_aplicacao && a.proxima_aplicacao >= hojeStr && a.proxima_aplicacao <= limiteStr) {
        agendamentos.push({ data: a.proxima_aplicacao, a });
      }
    }
    return agendamentos.sort((x, y) => x.data.localeCompare(y.data));
  }, [aplicacoes]);

  const detalheDia = diaSelecionado ? eventosPorDia.get(diaSelecionado) : null;

  function mudarMes(delta: number) {
    setMesRef((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  }

  function selecionarDia(d: Date) {
    const k = chaveDia(d);
    setDiaSelecionado(k);
    onSelectDia?.(k);
  }

  const hojeKey = chaveDia(hoje);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-card ring-1 ring-border/80 shadow-[var(--shadow-card)] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/60 bg-muted/20">
          <button
            type="button"
            onClick={() => mudarMes(-1)}
            className="w-9 h-9 rounded-xl bg-card ring-1 ring-border/60 flex items-center justify-center hover:bg-muted/40 transition"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center">
            <p className="text-[10px] uppercase font-extrabold tracking-[0.15em] text-muted-foreground">Calendário</p>
            <p className="text-base font-extrabold text-foreground capitalize">{tituloMes}</p>
          </div>
          <button
            type="button"
            onClick={() => mudarMes(1)}
            className="w-9 h-9 rounded-xl bg-card ring-1 ring-border/60 flex items-center justify-center hover:bg-muted/40 transition"
            aria-label="Próximo mês"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-4">
          <div className="grid grid-cols-7 gap-1 mb-1">
            {DIAS_SEM.map((d) => (
              <div key={d} className="text-center text-[10px] font-extrabold uppercase text-muted-foreground py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {diasDoMes.map((dia, i) => {
              if (!dia) return <div key={`empty-${i}`} className="aspect-square" />;

              const key = chaveDia(dia);
              const ev = eventosPorDia.get(key);
              const temAplicada = (ev?.aplicadas.length ?? 0) > 0;
              const temAgendada = (ev?.agendadas.length ?? 0) > 0;
              const sel = diaSelecionado === key;
              const ehHoje = key === hojeKey;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => selecionarDia(dia)}
                  className={`aspect-square rounded-xl flex flex-col items-center justify-center gap-0.5 transition relative ${
                    sel
                      ? "bg-primary text-primary-foreground ring-2 ring-primary shadow-sm"
                      : ehHoje
                        ? "bg-primary/10 ring-1 ring-primary/30 text-foreground"
                        : "hover:bg-muted/50 text-foreground"
                  }`}
                >
                  <span className={`text-sm font-extrabold tabular-nums ${sel ? "" : ehHoje ? "text-primary" : ""}`}>
                    {dia.getDate()}
                  </span>
                  {(temAplicada || temAgendada) && (
                    <div className="flex gap-0.5">
                      {temAplicada && (
                        <span className={`w-1.5 h-1.5 rounded-full ${sel ? "bg-primary-foreground" : "bg-primary"}`} />
                      )}
                      {temAgendada && (
                        <span className={`w-1.5 h-1.5 rounded-full ${sel ? "bg-gold" : "bg-amber-500"}`} />
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap gap-3 text-[10px] font-bold text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-primary" /> Aplicado</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500" /> Próxima dose</span>
          </div>
        </div>
      </div>

      {diaSelecionado && (
        <div className="rounded-2xl bg-card ring-1 ring-border/80 p-4">
          <p className="text-[10px] uppercase font-extrabold tracking-[0.15em] text-muted-foreground flex items-center gap-1.5 mb-3">
            <CalendarDays className="w-3.5 h-3.5" />
            {new Date(diaSelecionado + "T00:00:00").toLocaleDateString("pt-BR", {
              weekday: "long", day: "2-digit", month: "long", year: "numeric",
            })}
          </p>

          {!detalheDia || (detalheDia.aplicadas.length === 0 && detalheDia.agendadas.length === 0) ? (
            <p className="text-sm text-muted-foreground py-4 text-center">Nenhum evento neste dia</p>
          ) : (
            <div className="space-y-3">
              {detalheDia.aplicadas.length > 0 && (
                <div>
                  <p className="text-[10px] uppercase font-extrabold text-primary mb-2">Aplicações realizadas</p>
                  <div className="space-y-2">
                    {detalheDia.aplicadas.map((a) => (
                      <div key={`apl-${a.id}`} className="flex items-center gap-3 rounded-xl bg-muted/30 ring-1 ring-border/50 p-3">
                        <span className={`w-1 h-10 rounded-full shrink-0 ${CATEGORIA_COR[a.categoria ?? "Outro"] ?? CATEGORIA_COR.Outro}`} />
                        <div className="min-w-0 flex-1">
                          <p className="font-extrabold text-foreground truncate">{a.produto_nome}</p>
                          <p className="text-xs text-muted-foreground">{a.qtd_animais} animais · {moedaSanitario(a.custo_total)}</p>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary shrink-0">
                          {a.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {detalheDia.agendadas.length > 0 && (
                <div>
                  <p className="text-[10px] uppercase font-extrabold text-amber-700 mb-2">Próximas doses previstas</p>
                  <div className="space-y-2">
                    {detalheDia.agendadas.map((a) => (
                      <div key={`ag-${a.id}-${a.proxima_aplicacao}`} className="flex items-center gap-3 rounded-xl bg-amber-50 ring-1 ring-amber-200/60 p-3">
                        <Syringe className="w-4 h-4 text-amber-600 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="font-extrabold text-foreground truncate">{a.produto_nome}</p>
                          <p className="text-xs text-muted-foreground">Ref. aplicação de {formatDateShort(a.data)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {proximasSemana.length > 0 && (
        <div className="rounded-2xl bg-card ring-1 ring-border/80 p-4">
          <p className="text-[10px] uppercase font-extrabold tracking-[0.15em] text-muted-foreground flex items-center gap-1.5 mb-3">
            <Clock className="w-3.5 h-3.5" /> Próximos 14 dias
          </p>
          <div className="space-y-2">
            {proximasSemana.map(({ data, a }) => {
              const dias = Math.ceil((new Date(data + "T00:00:00").getTime() - hoje.getTime()) / 86400000);
              return (
                <button
                  key={`prox-${a.id}-${data}`}
                  type="button"
                  onClick={() => {
                    const d = new Date(data + "T00:00:00");
                    setMesRef(new Date(d.getFullYear(), d.getMonth(), 1));
                    setDiaSelecionado(data);
                  }}
                  className="w-full flex items-center gap-3 rounded-xl bg-muted/25 hover:bg-muted/40 ring-1 ring-border/50 p-3 text-left transition"
                >
                  <div className="w-12 shrink-0 text-center">
                    <p className="text-lg font-extrabold text-primary tabular-nums leading-none">
                      {new Date(data + "T00:00:00").getDate()}
                    </p>
                    <p className="text-[9px] uppercase font-bold text-muted-foreground">
                      {new Date(data + "T00:00:00").toLocaleDateString("pt-BR", { month: "short" })}
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-extrabold text-foreground truncate">{a.produto_nome}</p>
                    <p className="text-xs text-muted-foreground">{a.categoria ?? "Sanitário"}</p>
                  </div>
                  <span className={`text-xs font-extrabold shrink-0 ${dias <= 3 ? "text-amber-600" : "text-muted-foreground"}`}>
                    {dias === 0 ? "Hoje" : dias === 1 ? "Amanhã" : `Em ${dias}d`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function formatDateShort(s: string) {
  return new Date(s + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}
