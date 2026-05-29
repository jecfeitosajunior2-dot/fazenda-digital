import { FormEvent, useMemo, useState } from "react";
import { Pencil, Plus, Receipt, Trash2, TrendingDown, X } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { EmptyState } from "@/components/States";
import ConfirmDelete from "@/components/ConfirmDelete";
import { toast } from "@/hooks/use-toast";
import { notifyPersistOutcome } from "@/lib/persist-toast";
import { formatBRL, formatDateBR, useFazendaLocalData } from "@/lib/local-store";
import SyncPendingBadge from "@/components/SyncPendingBadge";

const CATEGORIAS = ["Ração", "Sal mineral", "Vacina", "Medicamentos", "Combustível", "Mão de obra", "Frete", "Manutenção", "Outros"];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function emptyForm() {
  return {
    data: today(),
    categoria: "Ração",
    descricao: "",
    fornecedor: "",
    valor: "",
    observacao: "",
  };
}

export default function Custos() {
  const { data, addCusto, updateCusto, removeCusto, isMutating } = useFazendaLocalData();
  const [formOpen, setFormOpen] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<{ id: string; nome: string } | null>(null);
  const [form, setForm] = useState(emptyForm());

  const total = useMemo(() => data.custos.reduce((sum, custo) => sum + custo.valor, 0), [data.custos]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.descricao.trim()) {
      toast({ title: "Informe a descrição do custo" });
      return;
    }
    if (Number(form.valor) <= 0) {
      toast({ title: "Informe o valor do custo" });
      return;
    }

    const payload = {
      data: form.data,
      categoria: form.categoria,
      descricao: form.descricao,
      fornecedor: form.fornecedor,
      valor: Number(form.valor) || 0,
      observacao: form.observacao,
    };

    if (editandoId) {
      const outcome = await updateCusto(editandoId, payload);
      notifyPersistOutcome(outcome, { persistedTitle: "Custo atualizado no servidor" });
    } else {
      const outcome = await addCusto(payload);
      notifyPersistOutcome(outcome, { persistedTitle: "Custo confirmado no servidor" });
    }
    setForm(emptyForm());
    setEditandoId(null);
    setFormOpen(false);
  }

  function abrirNovoCusto() {
    setEditandoId(null);
    setForm(emptyForm());
    setFormOpen(true);
  }

  function abrirEdicao(custo: (typeof data.custos)[number]) {
    setEditandoId(custo.id);
    setForm({
      data: custo.data,
      categoria: custo.categoria,
      descricao: custo.descricao,
      fornecedor: custo.fornecedor ?? "",
      valor: String(custo.valor || ""),
      observacao: custo.observacao ?? "",
    });
    setFormOpen(true);
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-9 pb-7 sm:px-10" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-4xl mx-auto text-primary-foreground flex items-center justify-between gap-4">
          <div>
            <p className="text-sm opacity-80 font-medium">Financeiro</p>
            <h1 className="text-3xl font-extrabold leading-tight">Custos</h1>
            <p className="text-sm opacity-85 mt-1">{formatBRL(total)} lançados</p>
          </div>
          <button
            onClick={abrirNovoCusto}
            disabled={isMutating}
            className="h-12 px-4 rounded-xl bg-gold text-primary font-extrabold flex items-center gap-2 shadow-[var(--shadow-card)] active:scale-[0.98] transition"
          >
            <Plus className="w-5 h-5" /> Novo
          </button>
        </div>
      </header>

      <section className="max-w-4xl mx-auto px-4 sm:px-8 -mt-3 space-y-4">
        <article className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)]">
          <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wide">Total de custos</p>
          <p className="text-2xl font-extrabold text-danger mt-2">{formatBRL(total)}</p>
        </article>

        {formOpen && (
          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold text-foreground">{editandoId ? "Editar custo" : "Novo custo"}</h2>
              <button type="button" onClick={() => { setFormOpen(false); setEditandoId(null); }} className="w-9 h-9 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className="form-input" type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
              <select className="form-input" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                {CATEGORIAS.map((item) => <option key={item}>{item}</option>)}
              </select>
              <input className="form-input" placeholder="Descrição *" value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} />
              <input className="form-input" placeholder="Fornecedor" value={form.fornecedor} onChange={(e) => setForm({ ...form, fornecedor: e.target.value })} />
              <input className="form-input sm:col-span-2" type="number" min="0" step="0.01" placeholder="Valor *" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} />
            </div>
            <textarea className="form-input h-24 py-3" placeholder="Observações" value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} />
            <button
              disabled={isMutating}
              className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold hover:bg-primary-light transition-colors disabled:opacity-70"
            >
              {isMutating ? "Salvando..." : editandoId ? "Salvar alterações" : "Registrar custo"}
            </button>
          </form>
        )}

        <div className="space-y-3">
          {data.custos.length === 0 ? (
            <EmptyState icon={<Receipt className="w-10 h-10" />} title="Nenhum custo registrado" message="Controle alimentação, sanidade, fretes e despesas da fazenda." />
          ) : data.custos.map((custo) => (
            <article key={custo.id} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-danger/10 text-danger flex items-center justify-center shrink-0">
                <TrendingDown className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-extrabold text-foreground truncate">{custo.descricao}</h3>
                  <SyncPendingBadge syncStatus={custo.syncStatus} id={custo.id} />
                  <p className="font-extrabold text-danger whitespace-nowrap">{formatBRL(custo.valor)}</p>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {formatDateBR(custo.data)} · {custo.categoria}{custo.fornecedor ? ` · ${custo.fornecedor}` : ""}
                </p>
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <button onClick={() => abrirEdicao(custo)} className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20" aria-label="Editar custo">
                  <Pencil className="w-4 h-4" />
                </button>
                <button onClick={() => setConfirmar({ id: custo.id, nome: custo.descricao })} className="w-10 h-10 rounded-xl bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/20" aria-label="Excluir custo">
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
        description={confirmar ? <>O custo <strong>{confirmar.nome}</strong> será removido permanentemente.</> : null}
        confirmLabel="Excluir custo"
        onConfirm={() => {
          if (confirmar) { removeCusto(confirmar.id); toast({ title: "Custo excluído" }); setConfirmar(null); }
        }}
      />

      <BottomNav />
    </main>
  );
}
