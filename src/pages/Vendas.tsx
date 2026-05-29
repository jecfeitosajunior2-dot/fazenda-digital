import { FormEvent, useMemo, useState } from "react";
import { Check, DollarSign, Pencil, Plus, Search, ShoppingCart, Tag, Trash2, X } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { EmptyState } from "@/components/States";
import ConfirmDelete from "@/components/ConfirmDelete";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { notifyPersistOutcome } from "@/lib/persist-toast";
import { formatBRL, formatDateBR, useFazendaLocalData, type AnimalLocal } from "@/lib/local-store";
import SyncPendingBadge from "@/components/SyncPendingBadge";

function today() {
  return new Date().toISOString().slice(0, 10);
}

interface FormState {
  data: string;
  comprador: string;
  qtd_cabecas: string;
  peso_total_kg: string;
  preco_arroba: string;
  valor_total: string;
  observacao: string;
  brincos_ids: string[];
}

function emptyForm(): FormState {
  return {
    data: today(),
    comprador: "",
    qtd_cabecas: "",
    peso_total_kg: "",
    preco_arroba: "",
    valor_total: "",
    observacao: "",
    brincos_ids: [],
  };
}

function calcularValor(pesoKg: number, precoArroba: number) {
  if (!Number.isFinite(pesoKg) || !Number.isFinite(precoArroba) || pesoKg <= 0 || precoArroba <= 0) return "";
  return ((pesoKg / 30) * precoArroba).toFixed(2);
}

export default function Vendas() {
  const { data, addVenda, updateVenda, removeVenda, isMutating } = useFazendaLocalData();
  const [formOpen, setFormOpen] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<{ id: string; nome: string } | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerBusca, setPickerBusca] = useState("");
  const [pickerSelecionados, setPickerSelecionados] = useState<Set<string>>(new Set());

  const total = useMemo(() => data.vendas.reduce((sum, venda) => sum + venda.valor_total, 0), [data.vendas]);
  const cabecas = useMemo(() => data.vendas.reduce((sum, venda) => sum + venda.qtd_cabecas, 0), [data.vendas]);

  // Animais disponíveis (ativos) — vendidos/mortos ficam fora
  const animaisDisponiveis = useMemo(
    () => data.animais.filter((a) => a.status === "ativo"),
    [data.animais],
  );

  // Mapa rápido id->animal pra mostrar chips dos já selecionados
  const mapaAnimais = useMemo(() => {
    const m = new Map<string, AnimalLocal>();
    for (const a of data.animais) m.set(a.id, a);
    return m;
  }, [data.animais]);

  const animaisFiltrados = useMemo(() => {
    const termo = pickerBusca.trim().toLowerCase();
    if (!termo) return animaisDisponiveis;
    return animaisDisponiveis.filter((a) =>
      a.brinco.toLowerCase().includes(termo) ||
      (a.categoria ?? "").toLowerCase().includes(termo) ||
      (a.lote ?? "").toLowerCase().includes(termo),
    );
  }, [animaisDisponiveis, pickerBusca]);

  function abrirPicker() {
    setPickerSelecionados(new Set(form.brincos_ids));
    setPickerBusca("");
    setPickerOpen(true);
  }

  function togglePicker(id: string) {
    setPickerSelecionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function confirmarPicker() {
    const ids = Array.from(pickerSelecionados);
    const pesoTotal = ids.reduce((sum, id) => {
      const a = mapaAnimais.get(id);
      return sum + (a?.peso_atual ?? 0);
    }, 0);
    const precoNum = Number(form.preco_arroba);
    const valorTotal = calcularValor(pesoTotal, precoNum);
    setForm((prev) => ({
      ...prev,
      brincos_ids: ids,
      qtd_cabecas: String(ids.length),
      peso_total_kg: pesoTotal > 0 ? pesoTotal.toFixed(1) : "",
      valor_total: valorTotal || prev.valor_total,
    }));
    setPickerOpen(false);
  }

  function removerBrincoSelecionado(id: string) {
    const ids = form.brincos_ids.filter((b) => b !== id);
    const pesoTotal = ids.reduce((sum, x) => sum + (mapaAnimais.get(x)?.peso_atual ?? 0), 0);
    const precoNum = Number(form.preco_arroba);
    setForm((prev) => ({
      ...prev,
      brincos_ids: ids,
      qtd_cabecas: String(ids.length),
      peso_total_kg: pesoTotal > 0 ? pesoTotal.toFixed(1) : "",
      valor_total: calcularValor(pesoTotal, precoNum) || prev.valor_total,
    }));
  }

  function setPrecoArroba(valor: string) {
    setForm((prev) => {
      const pesoNum = Number(prev.peso_total_kg);
      const precoNum = Number(valor);
      const auto = calcularValor(pesoNum, precoNum);
      return { ...prev, preco_arroba: valor, valor_total: auto || prev.valor_total };
    });
  }

  function setPesoManual(valor: string) {
    setForm((prev) => {
      const pesoNum = Number(valor);
      const precoNum = Number(prev.preco_arroba);
      const auto = calcularValor(pesoNum, precoNum);
      return { ...prev, peso_total_kg: valor, valor_total: auto || prev.valor_total };
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.comprador.trim()) {
      toast({ title: "Informe o comprador" });
      return;
    }
    if (Number(form.valor_total) <= 0) {
      toast({ title: "Informe o valor da venda" });
      return;
    }

    const brincosResumo = form.brincos_ids
      .map((id) => mapaAnimais.get(id)?.brinco)
      .filter(Boolean)
      .join(", ");
    const observacaoFinal = brincosResumo
      ? `${form.observacao ? form.observacao.trim() + "\n" : ""}Brincos vendidos: ${brincosResumo}`.trim()
      : form.observacao;

    const payload = {
      data: form.data,
      comprador: form.comprador,
      qtd_cabecas: Number(form.qtd_cabecas) || 0,
      peso_total_kg: Number(form.peso_total_kg) || 0,
      preco_arroba: Number(form.preco_arroba) || 0,
      valor_total: Number(form.valor_total) || 0,
      observacao: observacaoFinal,
    };

    if (editandoId) {
      const outcome = await updateVenda(editandoId, payload);
      notifyPersistOutcome(outcome, { persistedTitle: "Venda atualizada no servidor" });
    } else {
      const outcome = await addVenda(payload);
      notifyPersistOutcome(outcome, { persistedTitle: "Venda confirmada no servidor" });
    }
    setForm(emptyForm());
    setEditandoId(null);
    setFormOpen(false);
  }

  function abrirNovaVenda() {
    setEditandoId(null);
    setForm(emptyForm());
    setFormOpen(true);
  }

  function abrirEdicao(venda: (typeof data.vendas)[number]) {
    setEditandoId(venda.id);
    setForm({
      data: venda.data,
      comprador: venda.comprador,
      qtd_cabecas: String(venda.qtd_cabecas || ""),
      peso_total_kg: String(venda.peso_total_kg || ""),
      preco_arroba: String(venda.preco_arroba || ""),
      valor_total: String(venda.valor_total || ""),
      observacao: venda.observacao ?? "",
      brincos_ids: [],
    });
    setFormOpen(true);
  }

  // Seleciona/deseleciona todos os filtrados no picker
  function selecionarTodosFiltrados() {
    setPickerSelecionados((prev) => {
      const next = new Set(prev);
      const todosJa = animaisFiltrados.every((a) => next.has(a.id));
      if (todosJa) {
        for (const a of animaisFiltrados) next.delete(a.id);
      } else {
        for (const a of animaisFiltrados) next.add(a.id);
      }
      return next;
    });
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-9 pb-7 sm:px-10" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-4xl mx-auto text-primary-foreground flex items-center justify-between gap-4">
          <div>
            <p className="text-sm opacity-80 font-medium">Comercial</p>
            <h1 className="text-3xl font-extrabold leading-tight">Vendas</h1>
            <p className="text-sm opacity-85 mt-1">{formatBRL(total)} · {cabecas} cabeças</p>
          </div>
          <button
            onClick={abrirNovaVenda}
            disabled={isMutating}
            className="h-12 px-4 rounded-xl bg-gold text-primary font-extrabold flex items-center gap-2 shadow-[var(--shadow-card)] active:scale-[0.98] transition"
          >
            <Plus className="w-5 h-5" /> Nova
          </button>
        </div>
      </header>

      <section className="max-w-4xl mx-auto px-4 sm:px-8 -mt-3 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <article className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)]">
            <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">Faturamento</p>
            <p className="text-xl font-extrabold text-primary mt-2">{formatBRL(total)}</p>
          </article>
          <article className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)]">
            <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">Cabeças</p>
            <p className="text-xl font-extrabold text-primary mt-2">{cabecas}</p>
          </article>
        </div>

        {formOpen && (
          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold text-foreground">{editandoId ? "Editar venda" : "Nova venda"}</h2>
              <button type="button" onClick={() => { setFormOpen(false); setEditandoId(null); }} className="w-9 h-9 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className="form-input" type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
              <input className="form-input" placeholder="Comprador *" value={form.comprador} onChange={(e) => setForm({ ...form, comprador: e.target.value })} />
            </div>

            {/* Card de seleção de brincos — substitui o input de quantidade */}
            <button
              type="button"
              onClick={abrirPicker}
              className="w-full text-left rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 hover:bg-primary/10 transition p-4 flex items-center gap-3"
            >
              <div className="w-12 h-12 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <Tag className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-wide font-bold text-primary">Brincos selecionados</p>
                {form.brincos_ids.length === 0 ? (
                  <p className="text-sm text-muted-foreground mt-0.5">Toque para escolher os animais que vão na venda</p>
                ) : (
                  <p className="text-sm text-foreground font-semibold mt-0.5">
                    {form.brincos_ids.length} cabeça{form.brincos_ids.length === 1 ? "" : "s"} · {Number(form.peso_total_kg || 0).toFixed(1).replace(".", ",")} kg
                  </p>
                )}
              </div>
              <span className="text-primary font-extrabold text-sm shrink-0">{form.brincos_ids.length > 0 ? "Editar" : "Selecionar"}</span>
            </button>

            {form.brincos_ids.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {form.brincos_ids.map((id) => {
                  const a = mapaAnimais.get(id);
                  if (!a) return null;
                  return (
                    <span key={id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
                      {a.brinco}
                      <button type="button" onClick={() => removerBrincoSelecionado(id)} className="hover:bg-primary/20 rounded-full p-0.5" aria-label="Remover">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-muted-foreground">Peso total (kg)</span>
                <input className="form-input mt-1" type="number" min="0" step="0.1" placeholder="0,0" value={form.peso_total_kg} onChange={(e) => setPesoManual(e.target.value)} />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-muted-foreground">Preço por arroba *</span>
                <input className="form-input mt-1" type="number" min="0" step="0.01" placeholder="R$ /@" value={form.preco_arroba} onChange={(e) => setPrecoArroba(e.target.value)} />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-muted-foreground">Valor total *</span>
                <input className="form-input mt-1 font-extrabold text-primary" type="number" min="0" step="0.01" placeholder="0,00" value={form.valor_total} onChange={(e) => setForm({ ...form, valor_total: e.target.value })} />
              </label>
            </div>

            {form.brincos_ids.length > 0 && Number(form.peso_total_kg) > 0 && (
              <p className="text-xs text-muted-foreground">
                Equivale a <strong className="text-foreground">{(Number(form.peso_total_kg) / 30).toFixed(1).replace(".", ",")} @</strong> · média de <strong className="text-foreground">{(Number(form.peso_total_kg) / form.brincos_ids.length).toFixed(0)} kg/cabeça</strong>
              </p>
            )}

            <textarea className="form-input h-20 py-3" placeholder="Observações" value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} />
            <button
              disabled={isMutating}
              className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold hover:bg-primary-light transition-colors disabled:opacity-70"
            >
              {isMutating ? "Salvando..." : editandoId ? "Salvar alterações" : "Registrar venda"}
            </button>
          </form>
        )}

        <div className="space-y-3">
          {data.vendas.length === 0 ? (
            <EmptyState icon={<ShoppingCart className="w-10 h-10" />} title="Nenhuma venda registrada" message="Lance vendas com quantidade, peso, arroba e valor total." />
          ) : data.vendas.map((venda) => (
            <article key={venda.id} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-success/10 text-success flex items-center justify-center shrink-0">
                <DollarSign className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-extrabold text-foreground truncate">{venda.comprador}</h3>
                  <SyncPendingBadge syncStatus={venda.syncStatus} id={venda.id} />
                  <p className="font-extrabold text-primary whitespace-nowrap">{formatBRL(venda.valor_total)}</p>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {formatDateBR(venda.data)} · {venda.qtd_cabecas} cabeças · {(venda.peso_total_kg / 30).toFixed(1).replace(".", ",")} @
                </p>
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <button onClick={() => abrirEdicao(venda)} className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20" aria-label="Editar venda">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={() => setConfirmar({ id: venda.id, nome: venda.comprador })} className="w-10 h-10 rounded-xl bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/20" aria-label="Excluir venda">
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <ConfirmDelete
        open={!!confirmar}
        onOpenChange={(o) => !o && setConfirmar(null)}
        title="Você tem certeza que quer excluir?"
        description={confirmar ? <>A venda para <strong>{confirmar.nome}</strong> será removida permanentemente.</> : null}
        confirmLabel="Excluir venda"
        onConfirm={() => {
          if (confirmar) { removeVenda(confirmar.id); toast({ title: "Venda excluída" }); setConfirmar(null); }
        }}
      />

      {/* Dialog de seleção de brincos */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] flex flex-col p-0 gap-0">
          <DialogHeader className="p-4 pb-3 border-b border-border">
            <DialogTitle className="text-lg font-extrabold">Selecionar brincos</DialogTitle>
            <p className="text-xs text-muted-foreground">
              {pickerSelecionados.size} de {animaisDisponiveis.length} selecionados
            </p>
          </DialogHeader>

          <div className="p-3 border-b border-border space-y-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                autoFocus
                className="form-input pl-10"
                placeholder="Buscar brinco, categoria ou lote..."
                value={pickerBusca}
                onChange={(e) => setPickerBusca(e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={selecionarTodosFiltrados}
              className="text-xs font-bold text-primary hover:underline"
            >
              {animaisFiltrados.length > 0 && animaisFiltrados.every((a) => pickerSelecionados.has(a.id))
                ? "Desmarcar todos"
                : `Selecionar todos (${animaisFiltrados.length})`}
            </button>
          </div>

          <div className="overflow-y-auto flex-1 p-2">
            {animaisFiltrados.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-10">Nenhum animal encontrado</p>
            ) : (
              <ul className="space-y-1.5">
                {animaisFiltrados.map((a) => {
                  const selecionado = pickerSelecionados.has(a.id);
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => togglePicker(a.id)}
                        className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition text-left ${
                          selecionado
                            ? "border-primary bg-primary/10"
                            : "border-border bg-card hover:bg-muted/40"
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${selecionado ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                          {selecionado ? <Check className="w-5 h-5" /> : <Tag className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-extrabold text-foreground">Brinco {a.brinco}</p>
                          <p className="text-xs text-muted-foreground">
                            {a.categoria || "—"}
                            {a.peso_atual ? ` · ${a.peso_atual} kg` : ""}
                            {a.lote ? ` · ${a.lote}` : ""}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <DialogFooter className="p-3 border-t border-border flex-row gap-2 sm:gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="flex-1 h-11 rounded-xl bg-muted text-foreground font-bold"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={confirmarPicker}
              className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground font-extrabold"
            >
              Confirmar ({pickerSelecionados.size})
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </main>
  );
}
