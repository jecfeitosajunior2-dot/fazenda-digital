import { FormEvent, ReactNode, useMemo, useState } from "react";
import { CalendarDays, Download, Pencil, Plus, Trash2, X } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { EmptyState } from "@/components/States";
import { toast } from "@/hooks/use-toast";
import { formatDateBR, useFazendaLocalData, type ModuloOperacionalLocal } from "@/lib/local-store";
import ExportDialog from "@/components/ExportDialog";
import ConfirmDelete from "@/components/ConfirmDelete";

export type OperationalField = {
  key: string;
  label: string;
  placeholder?: string;
  type?: "text" | "number" | "date" | "select";
  options?: string[];
  required?: boolean;
};

export type OperationalModuleConfig = {
  modulo: ModuloOperacionalLocal;
  title: string;
  subtitle: string;
  icon: ReactNode;
  actionLabel: string;
  emptyTitle: string;
  emptyMessage: string;
  titlePlaceholder: string;
  statusOptions: string[];
  fields: OperationalField[];
};

function initialForm(status: string) {
  return { data: new Date().toISOString().slice(0, 10), titulo: "", status, brinco: "", observacao: "" };
}

export default function OperationalModule({ config }: { config: OperationalModuleConfig }) {
  const { data, addRegistro, updateRegistro, removeRegistro } = useFazendaLocalData();
  const [formOpen, setFormOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState<{ id: string; titulo: string } | null>(null);
  const [form, setForm] = useState<Record<string, string>>(initialForm(config.statusOptions[0] ?? ""));

  const registros = useMemo(
    () => data.registros.filter((registro) => registro.modulo === config.modulo),
    [config.modulo, data.registros],
  );

  function setValue(key: string, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.titulo?.trim()) {
      toast({ title: `Informe ${config.title.toLowerCase()}` });
      return;
    }

    const missing = config.fields.find((field) => field.required && !form[field.key]?.trim());
    if (missing) {
      toast({ title: `Preencha: ${missing.label}` });
      return;
    }

    const payload = {
      modulo: config.modulo,
      data: form.data,
      titulo: form.titulo,
      status: form.status,
      brinco: form.brinco,
      observacao: form.observacao,
      campos: Object.fromEntries(config.fields.map((field) => [field.key, field.type === "number" ? Number(form[field.key] || 0) : form[field.key] || null])),
    };

    if (editandoId) {
      updateRegistro(editandoId, payload);
      toast({ title: "Registro atualizado" });
    } else {
      addRegistro(payload);
      toast({ title: "Registro salvo" });
    }
    setForm(initialForm(config.statusOptions[0] ?? ""));
    setEditandoId(null);
    setFormOpen(false);
  }

  function abrirNovo() {
    setEditandoId(null);
    setForm(initialForm(config.statusOptions[0] ?? ""));
    setFormOpen(true);
  }

  function abrirEdicao(registro: (typeof registros)[number]) {
    setEditandoId(registro.id);
    setForm({
      data: registro.data,
      titulo: registro.titulo,
      status: registro.status ?? config.statusOptions[0] ?? "",
      brinco: registro.brinco ?? "",
      observacao: registro.observacao ?? "",
      ...Object.fromEntries(config.fields.map((field) => [field.key, registro.campos[field.key] != null ? String(registro.campos[field.key]) : ""])),
    });
    setFormOpen(true);
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-9 pb-7 sm:px-10" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-4xl mx-auto text-primary-foreground flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-12 h-12 rounded-2xl bg-white/15 text-gold flex items-center justify-center shrink-0">{config.icon}</span>
            <div className="min-w-0">
              <p className="text-sm opacity-80 font-medium">{config.subtitle}</p>
              <h1 className="text-3xl font-extrabold leading-tight truncate">{config.title}</h1>
              <p className="text-sm opacity-85 mt-1">{registros.length} registros</p>
            </div>
          </div>
          <button onClick={abrirNovo} className="h-12 px-4 rounded-xl bg-gold text-primary font-extrabold flex items-center gap-2 shadow-[var(--shadow-card)] active:scale-[0.98] transition">
            <Plus className="w-5 h-5" /> Novo
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-8 mt-4 flex flex-wrap gap-2 justify-end">
        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="h-10 px-3 rounded-xl border border-border bg-card text-foreground text-sm font-bold flex items-center gap-2 hover:bg-muted/40 transition"
        >
          <Download className="w-4 h-4" /> Exportar com filtros
        </button>
      </div>

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        modulo={config.modulo}
        titulo={config.title}
        registros={registros}
        fields={config.fields}
        statusOptions={config.statusOptions}
      />

      <section className="max-w-4xl mx-auto px-4 sm:px-8 -mt-3 space-y-4">
        {formOpen && (
          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold text-foreground">{editandoId ? "Editar registro" : config.actionLabel}</h2>
              <button type="button" onClick={() => { setFormOpen(false); setEditandoId(null); }} className="w-9 h-9 rounded-xl bg-muted text-muted-foreground flex items-center justify-center"><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input className="form-input" placeholder={config.titlePlaceholder} value={form.titulo} onChange={(e) => setValue("titulo", e.target.value)} />
              <input className="form-input" placeholder="Brinco/lote relacionado" value={form.brinco} onChange={(e) => setValue("brinco", e.target.value)} />
              <input className="form-input" type="date" value={form.data} onChange={(e) => setValue("data", e.target.value)} />
              <select className="form-input" value={form.status} onChange={(e) => setValue("status", e.target.value)}>{config.statusOptions.map((status) => <option key={status}>{status}</option>)}</select>
              {config.fields.map((field) => <FieldInput key={field.key} field={field} value={form[field.key] ?? ""} onChange={(value) => setValue(field.key, value)} />)}
            </div>
            <textarea className="form-input h-24 py-3" placeholder="Observações" value={form.observacao} onChange={(e) => setValue("observacao", e.target.value)} />
            <button className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold hover:bg-primary-light transition-colors">{editandoId ? "Salvar alterações" : "Salvar"}</button>
          </form>
        )}

        <div className="space-y-3">
          {registros.length === 0 ? <EmptyState icon={config.icon} title={config.emptyTitle} message={config.emptyMessage} /> : registros.map((registro) => (
            <article key={registro.id} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] flex items-start gap-3">
              <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">{config.icon}</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap"><h3 className="font-extrabold text-foreground">{registro.titulo}</h3>{registro.status && <span className="px-2 py-0.5 rounded-full bg-gold/15 text-gold text-[11px] font-bold">{registro.status}</span>}</div>
                <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1"><CalendarDays className="w-4 h-4" /> {formatDateBR(registro.data)}{registro.brinco ? ` · ${registro.brinco}` : ""}</p>
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-muted-foreground">{config.fields.map((field) => registro.campos[field.key] ? <span key={field.key}><strong>{field.label}:</strong> {String(registro.campos[field.key])}</span> : null)}</div>
                {registro.observacao && <p className="text-sm text-muted-foreground mt-2">{registro.observacao}</p>}
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <button onClick={() => abrirEdicao(registro)} className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20" aria-label="Editar registro"><Pencil className="w-4 h-4" /></button>
                <button onClick={() => setConfirmar({ id: registro.id, titulo: registro.titulo })} className="w-10 h-10 rounded-xl bg-danger/10 text-danger flex items-center justify-center hover:bg-danger/20" aria-label="Excluir registro"><Trash2 className="w-5 h-5" /></button>
              </div>
            </article>
          ))}
        </div>
      </section>
      <ConfirmDelete
        open={!!confirmar}
        onOpenChange={(o) => !o && setConfirmar(null)}
        description={confirmar ? <>O registro <strong>{confirmar.titulo}</strong> será removido permanentemente.</> : null}
        confirmLabel="Excluir registro"
        onConfirm={() => {
          if (!confirmar) return;
          removeRegistro(confirmar.id);
          if (editandoId === confirmar.id) { setEditandoId(null); setFormOpen(false); }
          toast({ title: "Registro excluído" });
          setConfirmar(null);
        }}
      />
      <BottomNav />
    </main>
  );
}

function FieldInput({ field, value, onChange }: { field: OperationalField; value: string; onChange: (value: string) => void }) {
  if (field.type === "select") return <select className="form-input" value={value} onChange={(e) => onChange(e.target.value)}><option value="">{field.label}</option>{field.options?.map((option) => <option key={option}>{option}</option>)}</select>;
  return <input className="form-input" type={field.type ?? "text"} placeholder={field.placeholder ?? field.label} value={value} onChange={(e) => onChange(e.target.value)} />;
}