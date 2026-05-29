import { FormEvent, useMemo, useState } from "react";
import { Calculator, CircleDollarSign, Scale } from "lucide-react";
import BottomNav from "@/components/BottomNav";
import { formatBRL } from "@/lib/local-store";

export default function Calculadora() {
  const [form, setForm] = useState({
    pesoVivo: "500",
    rendimento: "52",
    valorArroba: "300",
    custoCabeca: "0",
    cabecas: "1",
  });

  const resultado = useMemo(() => {
    const pesoVivo = Number(form.pesoVivo) || 0;
    const rendimento = Number(form.rendimento) || 0;
    const valorArroba = Number(form.valorArroba) || 0;
    const custoCabeca = Number(form.custoCabeca) || 0;
    const cabecas = Number(form.cabecas) || 1;
    const carcacaKg = pesoVivo * (rendimento / 100);
    const arrobas = carcacaKg / 15;
    const valorPorCabeca = arrobas * valorArroba;
    const lucroPorCabeca = valorPorCabeca - custoCabeca;
    return {
      carcacaKg,
      arrobas,
      valorPorCabeca,
      lucroPorCabeca,
      totalArrobas: arrobas * cabecas,
      totalValor: valorPorCabeca * cabecas,
      totalLucro: lucroPorCabeca * cabecas,
    };
  }, [form]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-9 pb-7 sm:px-10" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-4xl mx-auto text-primary-foreground">
          <p className="text-sm opacity-80 font-medium">Simulação pecuária</p>
          <h1 className="text-3xl font-extrabold leading-tight">Calculadora</h1>
          <p className="text-sm opacity-85 mt-1">Arroba, rendimento, valor e lucro</p>
        </div>
      </header>

      <section className="max-w-4xl mx-auto px-4 sm:px-8 -mt-3 space-y-4">
        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Peso vivo por cabeça (kg)" value={form.pesoVivo} onChange={(value) => setForm({ ...form, pesoVivo: value })} />
            <Field label="Rendimento de carcaça (%)" value={form.rendimento} onChange={(value) => setForm({ ...form, rendimento: value })} />
            <Field label="Valor da arroba (R$)" value={form.valorArroba} onChange={(value) => setForm({ ...form, valorArroba: value })} />
            <Field label="Custo por cabeça (R$)" value={form.custoCabeca} onChange={(value) => setForm({ ...form, custoCabeca: value })} />
            <Field label="Quantidade de cabeças" value={form.cabecas} onChange={(value) => setForm({ ...form, cabecas: value })} />
          </div>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <ResultCard icon={<Scale className="w-5 h-5" />} label="Arrobas/cabeça" value={`${resultado.arrobas.toFixed(2).replace(".", ",")} @`} />
          <ResultCard icon={<CircleDollarSign className="w-5 h-5" />} label="Valor/cabeça" value={formatBRL(resultado.valorPorCabeca)} />
          <ResultCard icon={<Calculator className="w-5 h-5" />} label="Lucro/cabeça" value={formatBRL(resultado.lucroPorCabeca)} />
        </div>

        <article className="bg-card border border-border rounded-2xl p-5 shadow-[var(--shadow-card)]">
          <h2 className="font-extrabold text-foreground mb-4">Resultado do lote</h2>
          <div className="space-y-3">
            <Row label="Carcaça por cabeça" value={`${resultado.carcacaKg.toFixed(1).replace(".", ",")} kg`} />
            <Row label="Total de arrobas" value={`${resultado.totalArrobas.toFixed(2).replace(".", ",")} @`} />
            <Row label="Valor total" value={formatBRL(resultado.totalValor)} />
            <Row label="Lucro total" value={formatBRL(resultado.totalLucro)} />
          </div>
        </article>
      </section>

      <BottomNav />
    </main>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="space-y-1.5">
      <span className="text-xs font-bold text-muted-foreground uppercase tracking-wide">{label}</span>
      <input className="form-input" type="number" min="0" step="0.01" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function ResultCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <article className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] min-w-0">
      <div className="w-11 h-11 rounded-xl bg-gold/10 text-gold flex items-center justify-center">{icon}</div>
      <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wide mt-4">{label}</p>
      <p className="text-lg font-extrabold text-primary mt-1 truncate">{value}</p>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border last:border-b-0 pb-3 last:pb-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-extrabold text-foreground text-right">{value}</span>
    </div>
  );
}
