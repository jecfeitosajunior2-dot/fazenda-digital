import { FormEvent } from "react";
import {
  AlertTriangle, CalendarDays, Layers, Plus, Syringe, Tag, Trash2, Users,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { moedaSanitario } from "@/lib/sanitario-utils";

type Unidade = "ml" | "dose";

interface Produto {
  id: string;
  nome: string;
  categoria: string;
  unidade: Unidade;
  saldo_atual: number;
  custo_unitario: number;
}

export interface ItemAplicacaoForm {
  produto_id: string;
  dose: string;
  carencia: string;
  proxima: string;
}

interface LinhaPrevia {
  prod: Produto | null;
  dose: number;
  total: number;
  custoTotal: number;
  custoCabeca: number;
  cobertura: boolean;
  saldoApos: number;
}

interface PreviaManejo {
  linhas: LinhaPrevia[];
  custoTotalManejo: number;
  custoCabecaManejo: number;
  tudoCoberto: boolean;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editando: boolean;
  form: { data: string; status: string; observacao: string };
  setForm: (patch: Partial<{ data: string; status: string; observacao: string }>) => void;
  itens: ItemAplicacaoForm[];
  atualizarItem: (idx: number, patch: Partial<ItemAplicacaoForm>) => void;
  adicionarItem: () => void;
  removerItem: (idx: number) => void;
  brincosCount: number;
  onAbrirPicker: () => void;
  previaItens: PreviaManejo;
  opcoesProdutos: Produto[];
  resumoProdutoPorChave: Map<string, { saldo: number; custoUnitario: number; compras: number }>;
  chaveDeProduto: (p: Produto) => string;
  chaveDeAplicacao: (a: { produto_nome: string; categoria: string | null; unidade: Unidade }) => string;
  aplicacaoOriginalEditando: { produto_id: string | null; total_consumido: number; produto_nome: string; categoria: string | null; unidade: Unidade } | null;
  statusOpcoes: string[];
  onSubmit: () => void;
  isPending: boolean;
}

export default function AplicacaoManejoDialog({
  open,
  onOpenChange,
  editando,
  form,
  setForm,
  itens,
  atualizarItem,
  adicionarItem,
  removerItem,
  brincosCount,
  onAbrirPicker,
  previaItens,
  opcoesProdutos,
  resumoProdutoPorChave,
  chaveDeProduto,
  chaveDeAplicacao,
  aplicacaoOriginalEditando,
  statusOpcoes,
  onSubmit,
  isPending,
}: Props) {
  const produtosValidos = itens.filter((i) => i.produto_id && Number(i.dose) > 0).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden">
        {/* Header premium */}
        <div className="relative px-4 pt-5 pb-4 border-b border-border overflow-hidden shrink-0">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.08] via-transparent to-gold/5" />
          <DialogHeader className="relative">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center ring-1 ring-primary/15">
                <Syringe className="w-5 h-5" strokeWidth={2.2} />
              </span>
              <div>
                <DialogTitle className="text-xl font-extrabold tracking-tight">
                  {editando ? "Editar aplicação" : "Nova aplicação sanitária"}
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {editando ? "Altere dados do manejo e recalcule custos" : "Registre produtos aplicados no rebanho"}
                </p>
              </div>
            </div>
          </DialogHeader>
        </div>

        <form
          onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Contexto do manejo */}
            <section className="rounded-2xl bg-card ring-1 ring-border/80 p-4 space-y-3">
              <p className="text-[10px] uppercase font-extrabold tracking-[0.15em] text-muted-foreground">
                Contexto do manejo
              </p>
              <div className="grid grid-cols-2 gap-3">
                <label className="block col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-muted-foreground flex items-center gap-1 mb-1">
                    <CalendarDays className="w-3 h-3" /> Data *
                  </span>
                  <input
                    className="form-input h-11 rounded-xl"
                    type="date"
                    required
                    value={form.data}
                    onChange={(e) => setForm({ data: e.target.value })}
                  />
                </label>
                <label className="block col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-bold text-muted-foreground mb-1 block">Status</span>
                  <select
                    className="form-input h-11 rounded-xl"
                    value={form.status}
                    onChange={(e) => setForm({ status: e.target.value })}
                  >
                    {statusOpcoes.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={onAbrirPicker}
                className="w-full text-left rounded-xl ring-2 ring-dashed ring-primary/25 bg-gradient-to-br from-primary/[0.06] to-transparent hover:from-primary/10 transition p-3.5 flex items-center gap-3"
              >
                <div className="w-11 h-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-sm">
                  <Users className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] uppercase font-extrabold tracking-wide text-primary">Rebanho</p>
                  <p className="text-base font-extrabold text-foreground">
                    {brincosCount === 0 ? "Selecionar brincos" : `${brincosCount} ${brincosCount === 1 ? "animal" : "animais"}`}
                  </p>
                </div>
                <span className="shrink-0 h-8 px-3 rounded-full bg-primary/10 text-primary text-xs font-extrabold flex items-center">
                  {brincosCount > 0 ? "Editar" : "Escolher"}
                </span>
              </button>
            </section>

            {/* Produtos */}
            <section className="rounded-2xl bg-muted/30 ring-1 ring-border/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] uppercase font-extrabold tracking-[0.15em] text-primary flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" /> Produtos ({itens.length})
                </p>
                <button
                  type="button"
                  onClick={adicionarItem}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-primary text-primary-foreground text-xs font-extrabold hover:bg-primary-light transition shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar
                </button>
              </div>

              {itens.map((it, idx) => {
                const linha = previaItens.linhas[idx];
                const prod = linha?.prod ?? null;
                const opcoesDoItem = prod && !opcoesProdutos.some((p) => p.id === prod.id)
                  ? [prod, ...opcoesProdutos]
                  : opcoesProdutos;

                return (
                  <div key={idx} className="rounded-xl bg-card ring-1 ring-border/70 p-3.5 space-y-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[10px] uppercase font-extrabold text-muted-foreground">
                        <span className="w-5 h-5 rounded-md bg-primary/10 text-primary flex items-center justify-center text-[9px] font-black">
                          {idx + 1}
                        </span>
                        Produto
                      </span>
                      {itens.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removerItem(idx)}
                          className="w-8 h-8 rounded-lg text-danger hover:bg-danger/10 inline-flex items-center justify-center transition"
                          aria-label="Remover produto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <select
                      className="form-input h-11 rounded-xl"
                      required
                      value={it.produto_id}
                      onChange={(e) => atualizarItem(idx, { produto_id: e.target.value })}
                    >
                      <option value="">Selecione o produto</option>
                      {opcoesDoItem.map((p) => {
                        const resumo = resumoProdutoPorChave.get(chaveDeProduto(p));
                        const saldo = resumo?.saldo ?? p.saldo_atual;
                        const custoUnitario = resumo?.custoUnitario ?? p.custo_unitario;
                        const bonusEdicao = aplicacaoOriginalEditando && chaveDeProduto(p) === chaveDeAplicacao(aplicacaoOriginalEditando)
                          ? Number(aplicacaoOriginalEditando.total_consumido ?? 0)
                          : 0;
                        const saldoDisponivel = saldo + bonusEdicao;
                        return (
                          <option
                            key={p.id}
                            value={p.id}
                            disabled={saldoDisponivel <= 0 && p.id !== aplicacaoOriginalEditando?.produto_id}
                          >
                            {p.nome} — {saldoDisponivel.toFixed(1)} {p.unidade} ({moedaSanitario(custoUnitario)}/{p.unidade})
                          </option>
                        );
                      })}
                    </select>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10px] font-bold text-muted-foreground">
                          Dose/cab. ({prod?.unidade ?? "—"}) *
                        </span>
                        <input
                          className="form-input mt-1 h-11 rounded-xl"
                          type="number"
                          step="0.01"
                          required
                          value={it.dose}
                          onChange={(e) => atualizarItem(idx, { dose: e.target.value })}
                        />
                      </label>
                      <div className="flex flex-col justify-end">
                        {linha && prod && linha.total > 0 && (
                          <div className={`rounded-xl px-2.5 py-2 text-[11px] ring-1 ${
                            linha.cobertura
                              ? "bg-primary/[0.05] ring-primary/15 text-foreground"
                              : "bg-red-50 ring-red-200 text-red-700"
                          }`}>
                            <p>Total: <strong>{linha.total.toFixed(2)} {prod.unidade}</strong></p>
                            <p>Custo: <strong>{moedaSanitario(linha.custoTotal)}</strong></p>
                            {!linha.cobertura && (
                              <p className="font-bold flex items-center gap-1 mt-0.5">
                                <AlertTriangle className="w-3 h-3" /> Sem saldo
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40">
                      <label className="block">
                        <span className="text-[10px] font-bold text-muted-foreground">Carência (dias)</span>
                        <input
                          className="form-input mt-1 h-10 rounded-xl"
                          type="number"
                          min="0"
                          placeholder="0"
                          value={it.carencia}
                          onChange={(e) => atualizarItem(idx, { carencia: e.target.value })}
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] font-bold text-muted-foreground">Próxima aplicação</span>
                        <input
                          className="form-input mt-1 h-10 rounded-xl"
                          type="date"
                          value={it.proxima}
                          onChange={(e) => atualizarItem(idx, { proxima: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Prévia consolidada */}
            {brincosCount > 0 && previaItens.custoTotalManejo > 0 && (
              <div
                className={`rounded-2xl p-4 ring-1 overflow-hidden relative ${
                  previaItens.tudoCoberto
                    ? "ring-primary/20"
                    : "ring-red-300 bg-red-50/50"
                }`}
                style={previaItens.tudoCoberto ? { background: "var(--gradient-gold)" } : undefined}
              >
                {previaItens.tudoCoberto && (
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_100%_0%,rgba(255,255,255,0.3),transparent_55%)]" />
                )}
                <div className="relative">
                  <p className="text-[10px] uppercase font-extrabold tracking-widest text-primary/70 mb-2 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" /> Total do manejo
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[10px] uppercase font-bold text-primary/60">Custo total</p>
                      <p className="text-xl font-extrabold text-primary tabular-nums">{moedaSanitario(previaItens.custoTotalManejo)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-primary/60">Por cabeça</p>
                      <p className="text-xl font-extrabold text-primary tabular-nums">{moedaSanitario(previaItens.custoCabecaManejo)}</p>
                    </div>
                  </div>
                  {!previaItens.tudoCoberto && (
                    <p className="text-xs font-bold text-red-700 mt-2 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> Lance uma compra em Estoque para cobrir o saldo.
                    </p>
                  )}
                </div>
              </div>
            )}

            <label className="block">
              <span className="text-[10px] font-bold text-muted-foreground mb-1 block">Observações</span>
              <textarea
                className="form-input min-h-[80px] py-3 rounded-xl resize-none"
                placeholder="Anotações do manejo (opcional)"
                value={form.observacao}
                onChange={(e) => setForm({ observacao: e.target.value })}
              />
            </label>
          </div>

          {/* Footer fixo */}
          <div className="shrink-0 p-4 border-t border-border bg-card">
            <button
              type="submit"
              disabled={isPending || !previaItens.tudoCoberto || brincosCount === 0}
              className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold hover:bg-primary-light disabled:opacity-40 transition shadow-sm"
            >
              {isPending
                ? "Salvando..."
                : `Salvar manejo (${produtosValidos} produto${produtosValidos === 1 ? "" : "s"})`}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
