import { useEffect, useMemo, useState } from "react";
import { TrendingUp, TrendingDown, Pencil, Check, Coins, Beef, Scale, Activity } from "lucide-react";

const STORAGE_KEY = "fd:precoArroba";
const HIST_KEY = "fd:precoArrobaHist"; // [{ data, preco }]

const fmtBRL = (n: number) =>
  n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtBRLshort = (n: number) => {
  if (n >= 1_000_000) return `R$ ${(n / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}M`;
  if (n >= 1_000) return `R$ ${(n / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
  return `R$ ${fmtBRL(n)}`;
};

interface Props {
  totalArrobas: number;
  totalAnimais: number;
  pesoMedio: number;
}

export default function PatrimonioCard({ totalArrobas, totalAnimais, pesoMedio }: Props) {
  const [preco, setPreco] = useState<number>(() => {
    const v = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(v) && v > 0 ? v : 320;
  });
  const [precoAnterior, setPrecoAnterior] = useState<number | null>(null);
  const [editando, setEditando] = useState(false);
  const [draft, setDraft] = useState(preco.toFixed(2));

  useEffect(() => {
    try {
      const hist = JSON.parse(localStorage.getItem(HIST_KEY) || "[]") as { data: string; preco: number }[];
      if (hist.length > 0) setPrecoAnterior(hist[hist.length - 1].preco);
    } catch { /* noop */ }
  }, []);

  const patrimonio = useMemo(() => totalArrobas * preco, [totalArrobas, preco]);
  const valorPorCabeca = totalAnimais > 0 ? patrimonio / totalAnimais : 0;
  const arrobaCab = totalAnimais > 0 ? totalArrobas / totalAnimais : 0;
  const variacao = precoAnterior && precoAnterior > 0 ? ((preco - precoAnterior) / precoAnterior) * 100 : 0;
  const variacaoAbs = preco - (precoAnterior ?? preco);
  const subiu = variacao >= 0;

  const salvar = () => {
    const novo = Number(draft.replace(",", "."));
    if (!Number.isFinite(novo) || novo <= 0) return;
    try {
      const hist = JSON.parse(localStorage.getItem(HIST_KEY) || "[]") as { data: string; preco: number }[];
      hist.push({ data: new Date().toISOString(), preco });
      localStorage.setItem(HIST_KEY, JSON.stringify(hist.slice(-30)));
      setPrecoAnterior(preco);
    } catch { /* noop */ }
    localStorage.setItem(STORAGE_KEY, String(novo));
    setPreco(novo);
    setEditando(false);
  };

  return (
    <article
      className="relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white shadow-[0_24px_50px_-20px_rgba(0,0,0,0.65)] ring-1 ring-white/10"
      style={{
        background:
          "linear-gradient(135deg, #0A1410 0%, #0F1F18 30%, #122A20 60%, #0E2018 100%)",
      }}
    >
      {/* textura sutil de grão */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.06] mix-blend-overlay"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)",
          backgroundSize: "3px 3px",
        }}
      />
      {/* faixa dourada à esquerda */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 bottom-0 w-[6px] rounded-l-2xl"
        style={{ background: "linear-gradient(180deg, #FFD96B 0%, #C9A227 50%, #8C5E1F 100%)" }}
      />
      {/* glows sofisticados */}
      <div className="pointer-events-none absolute -top-24 -right-20 w-64 h-64 rounded-full bg-[#C9A227]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 -left-12 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl" />
      {/* highlight superior */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#C9A227]/60 to-transparent"
      />

      <header className="relative flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <span className="w-9 h-9 rounded-xl bg-[#C9A227] text-[#0D2818] flex items-center justify-center shadow-md">
            <Coins className="w-5 h-5" strokeWidth={2.4} />
          </span>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[#C9A227]">
              Patrimônio em Gado
            </p>
            <p className="text-[11px] text-white/70">Valor estimado de venda hoje</p>
          </div>
        </div>
        <span
          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold tabular-nums ${
            subiu ? "bg-emerald-400/20 text-emerald-300" : "bg-red-400/15 text-red-300"
          }`}
          title="Variação vs último preço salvo"
        >
          {subiu ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
          {variacao.toLocaleString("pt-BR", { maximumFractionDigits: 1, signDisplay: "always" })}%
        </span>
      </header>

      <div className="relative">
        <p className="text-[12px] text-white/70 mb-1">Você teria em caixa</p>
        <p className="text-[36px] sm:text-[44px] font-extrabold leading-none tabular-nums text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]">
          R$ <span className="text-[#FFD66B]">{fmtBRL(patrimonio)}</span>
        </p>
        <p className="text-[11.5px] text-white/65 mt-1.5 tabular-nums">
          {totalArrobas.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} @ ×{" "}
          R$ {fmtBRL(preco)}
          {precoAnterior && precoAnterior !== preco ? (
            <span className={`ml-2 ${subiu ? "text-emerald-300" : "text-red-300"}`}>
              ({variacaoAbs >= 0 ? "+" : ""}R$ {fmtBRL(Math.abs(variacaoAbs))} / @)
            </span>
          ) : null}
        </p>
      </div>

      {/* Preço editável */}
      <div className="relative mt-4 rounded-xl bg-white/[0.06] ring-1 ring-white/10 px-3 py-2.5 flex items-center gap-3">
        <span className="w-9 h-9 rounded-lg bg-[#C9A227]/15 text-[#C9A227] flex items-center justify-center">
          <Activity className="w-4 h-4" strokeWidth={2.4} />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-white/60">
            Preço da @ no mercado
          </p>
          {editando ? (
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[14px] font-bold text-white/85">R$</span>
              <input
                autoFocus
                inputMode="decimal"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && salvar()}
                className="bg-white/10 rounded-md px-2 py-1 w-24 text-[15px] font-extrabold text-white tabular-nums outline-none ring-1 ring-[#C9A227]/40 focus:ring-[#C9A227]"
              />
              <button
                onClick={salvar}
                className="ml-auto w-8 h-8 rounded-md bg-[#C9A227] text-[#0D2818] flex items-center justify-center"
                aria-label="Salvar preço"
              >
                <Check className="w-4 h-4" strokeWidth={3} />
              </button>
            </div>
          ) : (
            <div className="flex items-baseline gap-2">
              <p className="text-[20px] font-extrabold tabular-nums text-white">
                R$ {fmtBRL(preco)}
              </p>
              <button
                onClick={() => { setDraft(preco.toFixed(2)); setEditando(true); }}
                className="text-[10px] uppercase tracking-wider font-bold text-[#C9A227] hover:text-[#FFD66B] flex items-center gap-1"
              >
                <Pencil className="w-3 h-3" /> editar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mini-indicadores */}
      <div className="relative grid grid-cols-3 gap-2 mt-3">
        <Mini
          icon={<Beef className="w-3.5 h-3.5" />}
          label="R$/cabeça"
          value={fmtBRLshort(valorPorCabeca)}
        />
        <Mini
          icon={<Scale className="w-3.5 h-3.5" />}
          label="@/cabeça"
          value={`${arrobaCab.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} @`}
        />
        <Mini
          icon={<Activity className="w-3.5 h-3.5" />}
          label="Peso médio"
          value={`${Math.round(pesoMedio).toLocaleString("pt-BR")} kg`}
        />
      </div>

      <p className="relative mt-3 text-[10px] text-white/50 leading-snug">
        * Valor estimado se você vendesse todo o rebanho hoje. Atualize o preço da @ conforme o mercado da sua região.
      </p>
    </article>
  );
}

function Mini({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-lg bg-white/[0.05] ring-1 ring-white/10 px-2.5 py-2">
      <div className="flex items-center gap-1 text-[#C9A227]">
        {icon}
        <span className="text-[9.5px] uppercase tracking-wider font-bold text-white/60">{label}</span>
      </div>
      <p className="text-[13px] font-extrabold tabular-nums text-white mt-0.5 truncate">{value}</p>
    </div>
  );
}
