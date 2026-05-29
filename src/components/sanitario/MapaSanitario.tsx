import { useMemo, useState } from "react";
import { AlertCircle, Beef, CheckCircle2, ChevronDown, ChevronUp, Map as MapIcon, Search } from "lucide-react";
import { chaveProdutoSanitario, moedaSanitario } from "@/lib/sanitario-utils";

interface AplicacaoMapa {
  id: string;
  produto_nome: string;
  categoria: string | null;
  unidade: string;
  data: string;
  animais_ids: string[];
  proxima_aplicacao: string | null;
  custo_total: number;
}

interface AnimalLite {
  id: string;
  brinco: string;
  categoria: string | null;
}

interface LinhaMapa {
  chave: string;
  nome: string;
  categoria: string | null;
  unidade: string;
  tratadosIds: Set<string>;
  ultimaData: string | null;
  proximaMaisProxima: string | null;
  aplicacoesCount: number;
  custoTotal: number;
}

interface Props {
  aplicacoes: AplicacaoMapa[];
  animais: AnimalLite[];
  brincosPorAnimal: Map<string, string>;
}

const formatDate = (s: string) =>
  new Date(s + "T00:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

export default function MapaSanitario({ aplicacoes, animais, brincosPorAnimal }: Props) {
  const [busca, setBusca] = useState("");
  const [expandido, setExpandido] = useState<string | null>(null);

  const linhas = useMemo(() => {
    const mapa = new Map<string, LinhaMapa>();

    for (const a of aplicacoes) {
      const chave = chaveProdutoSanitario(a.produto_nome, a.categoria, a.unidade);
      const atual = mapa.get(chave) ?? {
        chave,
        nome: a.produto_nome,
        categoria: a.categoria,
        unidade: a.unidade,
        tratadosIds: new Set<string>(),
        ultimaData: null,
        proximaMaisProxima: null,
        aplicacoesCount: 0,
        custoTotal: 0,
      };

      for (const id of a.animais_ids ?? []) atual.tratadosIds.add(id);
      if (!atual.ultimaData || a.data > atual.ultimaData) atual.ultimaData = a.data;
      if (a.proxima_aplicacao) {
        if (!atual.proximaMaisProxima || a.proxima_aplicacao < atual.proximaMaisProxima) {
          atual.proximaMaisProxima = a.proxima_aplicacao;
        }
      }
      atual.aplicacoesCount += 1;
      atual.custoTotal += Number(a.custo_total ?? 0);
      mapa.set(chave, atual);
    }

    return Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [aplicacoes]);

  const linhasFiltradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return linhas;
    return linhas.filter((l) =>
      l.nome.toLowerCase().includes(t) || (l.categoria ?? "").toLowerCase().includes(t),
    );
  }, [linhas, busca]);

  const totalAnimais = animais.length;

  if (linhas.length === 0) {
    return (
      <div className="rounded-2xl bg-card ring-1 ring-border/80 p-8 text-center">
        <MapIcon className="w-10 h-10 mx-auto text-muted-foreground/50 mb-3" />
        <p className="font-bold text-foreground">Mapa indisponível</p>
        <p className="text-sm text-muted-foreground mt-1">Registre aplicações para ver a cobertura por produto.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          className="form-input pl-10 h-11 rounded-xl bg-card ring-1 ring-border/80"
          placeholder="Buscar produto no mapa..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="space-y-3">
        {linhasFiltradas.map((linha) => {
          const tratados = linha.tratadosIds.size;
          const pendentes = totalAnimais - tratados;
          const pct = totalAnimais > 0 ? Math.round((tratados / totalAnimais) * 100) : 0;
          const aberto = expandido === linha.chave;

          const idsPendentes = animais
            .filter((a) => !linha.tratadosIds.has(a.id))
            .map((a) => a.brinco)
            .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

          const idsTratados = Array.from(linha.tratadosIds)
            .map((id) => brincosPorAnimal.get(id))
            .filter((b): b is string => !!b)
            .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));

          const diasProxima = linha.proximaMaisProxima
            ? Math.ceil((new Date(linha.proximaMaisProxima + "T00:00:00").getTime() - Date.now()) / 86400000)
            : null;

          return (
            <article
              key={linha.chave}
              className="rounded-2xl bg-card ring-1 ring-border/80 shadow-[var(--shadow-card)] overflow-hidden"
            >
              <div className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-extrabold text-foreground truncate">{linha.nome}</h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {linha.categoria && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-primary/10 text-primary ring-1 ring-primary/15">
                          {linha.categoria}
                        </span>
                      )}
                      <span className="text-[10px] text-muted-foreground font-semibold">
                        {linha.aplicacoesCount} aplicaç{linha.aplicacoesCount === 1 ? "ão" : "ões"} · {moedaSanitario(linha.custoTotal)}
                      </span>
                    </div>
                  </div>
                  <div className={`shrink-0 w-12 h-12 rounded-xl flex items-center justify-center font-extrabold text-sm ${
                    pct >= 90 ? "bg-emerald-100 text-emerald-700" : pct >= 50 ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"
                  }`}>
                    {pct}%
                  </div>
                </div>

                {/* Barra de cobertura */}
                <div className="mt-4">
                  <div className="flex justify-between text-[10px] font-bold uppercase tracking-wide text-muted-foreground mb-1.5">
                    <span className="flex items-center gap-1 text-emerald-600">
                      <CheckCircle2 className="w-3 h-3" /> {tratados} tratados
                    </span>
                    <span className="flex items-center gap-1 text-amber-600">
                      <AlertCircle className="w-3 h-3" /> {pendentes} pendentes
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-muted overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                    <div
                      className="h-full bg-amber-400/70 transition-all duration-500"
                      style={{ width: `${100 - pct}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1.5 flex items-center gap-1">
                    <Beef className="w-3 h-3" /> {tratados} de {totalAnimais} animais ativos
                    {linha.ultimaData && <> · última: {formatDate(linha.ultimaData)}</>}
                  </p>
                </div>

                {linha.proximaMaisProxima && (
                  <div className="mt-3 rounded-xl bg-primary/[0.04] ring-1 ring-primary/10 px-3 py-2 text-xs">
                    <strong>Próxima dose:</strong> {formatDate(linha.proximaMaisProxima)}
                    {diasProxima !== null && (
                      <span className={`ml-1 font-bold ${diasProxima <= 7 ? "text-amber-600" : "text-muted-foreground"}`}>
                        ({diasProxima > 0 ? `em ${diasProxima}d` : diasProxima === 0 ? "hoje" : "atrasada"})
                      </span>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setExpandido(aberto ? null : linha.chave)}
                  className="mt-3 w-full flex items-center justify-center gap-1 h-9 rounded-xl bg-muted/40 hover:bg-muted/60 text-xs font-extrabold text-foreground transition"
                >
                  {aberto ? "Recolher detalhes" : "Ver tratados e pendentes"}
                  {aberto ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              </div>

              {aberto && (
                <div className="border-t border-border/60 bg-muted/20 p-4 grid sm:grid-cols-2 gap-4">
                  <div>
                    <p className="text-[10px] uppercase font-extrabold text-emerald-700 mb-2">
                      Tratados ({idsTratados.length})
                    </p>
                    <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                      {idsTratados.length === 0 ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : idsTratados.map((b) => (
                        <span key={b} className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">{b}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-extrabold text-amber-700 mb-2">
                      Pendentes ({idsPendentes.length})
                    </p>
                    <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                      {idsPendentes.length === 0 ? (
                        <span className="text-xs text-emerald-600 font-bold">Cobertura total ✓</span>
                      ) : idsPendentes.map((b) => (
                        <span key={b} className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[11px] font-bold">{b}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
