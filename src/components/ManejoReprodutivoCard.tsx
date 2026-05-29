import React from "react";
import { Syringe } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDateBR } from "@/lib/local-store";

export type ManejoReprodutivoForm = {
  iatf: boolean; data_iatf: string;
  iatf_touro_nome: string; iatf_touro_registro: string;
  iatf_semen_partida: string; iatf_semen_central: string; iatf_inseminador: string;
  data_diagnostico1: string; resultado_diagnostico1: "" | "prenha" | "vazia";
  data_iatf2: string;
  iatf2_touro_nome: string; iatf2_touro_registro: string;
  iatf2_semen_partida: string; iatf2_semen_central: string; iatf2_inseminador: string;
  data_diagnostico2: string; resultado_diagnostico2: "" | "prenha" | "vazia";
  monta_natural: boolean; data_monta: string;
  monta_touro_nome: string; monta_touro_brinco: string;
  data_diagnostico3: string; resultado_diagnostico3: "" | "prenha" | "vazia";
};

export const EMPTY_MANEJO_FORM: ManejoReprodutivoForm = {
  iatf: false, data_iatf: "",
  iatf_touro_nome: "", iatf_touro_registro: "",
  iatf_semen_partida: "", iatf_semen_central: "", iatf_inseminador: "",
  data_diagnostico1: "", resultado_diagnostico1: "",
  data_iatf2: "",
  iatf2_touro_nome: "", iatf2_touro_registro: "",
  iatf2_semen_partida: "", iatf2_semen_central: "", iatf2_inseminador: "",
  data_diagnostico2: "", resultado_diagnostico2: "",
  monta_natural: false, data_monta: "",
  monta_touro_nome: "", monta_touro_brinco: "",
  data_diagnostico3: "", resultado_diagnostico3: "",
};

function addDays(iso: string, days: number) {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function ManejoReprodutivoCard<T extends ManejoReprodutivoForm>({
  form, setForm,
}: {
  form: T;
  setForm: React.Dispatch<React.SetStateAction<T>>;
}) {
  const prevDiag1 = form.data_iatf ? addDays(form.data_iatf, 30) : "";
  const prevDiag2 = form.data_iatf2 ? addDays(form.data_iatf2, 30) : "";
  const prevDiag3 = form.data_monta ? addDays(form.data_monta, 30) : "";
  const mostraEtapa2 = form.iatf && form.resultado_diagnostico1 === "vazia";
  const mostraEtapa3 = mostraEtapa2 && form.resultado_diagnostico2 === "vazia";

  return (
    <div className="rounded-xl border border-gold/30 bg-gold/[0.06] p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-foreground font-bold text-sm">
          <Syringe className="w-4 h-4 text-gold" /> Manejo reprodutivo
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={form.iatf}
          onClick={() => setForm((c) => ({ ...c, iatf: !c.iatf }))}
          className={cn(
            "relative w-11 h-6 rounded-full transition-colors",
            form.iatf ? "bg-secondary-brand" : "bg-border",
          )}
        >
          <span className={cn(
            "absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform",
            form.iatf ? "translate-x-[22px]" : "translate-x-0.5",
          )} />
        </button>
      </div>
      <p className="text-[11px] text-muted-foreground leading-snug -mt-1">
        Registre o protocolo IATF, repescagem e monta natural. O diagnóstico é feito ~30 dias após cada cobertura.
      </p>

      {form.iatf && (
        <>
          <EtapaIATF
            titulo="1ª Inseminação (IATF)"
            corBadge="bg-gold text-primary"
            dataInseminacao={form.data_iatf}
            onDataInseminacao={(v) => setForm((c) => ({ ...c, data_iatf: v }))}
            touroNome={form.iatf_touro_nome}
            onTouroNome={(v) => setForm((c) => ({ ...c, iatf_touro_nome: v }))}
            touroRegistro={form.iatf_touro_registro}
            onTouroRegistro={(v) => setForm((c) => ({ ...c, iatf_touro_registro: v }))}
            semenPartida={form.iatf_semen_partida}
            onSemenPartida={(v) => setForm((c) => ({ ...c, iatf_semen_partida: v }))}
            semenCentral={form.iatf_semen_central}
            onSemenCentral={(v) => setForm((c) => ({ ...c, iatf_semen_central: v }))}
            inseminador={form.iatf_inseminador}
            onInseminador={(v) => setForm((c) => ({ ...c, iatf_inseminador: v }))}
            previsaoDiagnostico={prevDiag1}
            dataDiagnostico={form.data_diagnostico1}
            onDataDiagnostico={(v) => setForm((c) => ({ ...c, data_diagnostico1: v }))}
            resultado={form.resultado_diagnostico1}
            onResultado={(v) => setForm((c) => ({ ...c, resultado_diagnostico1: v }))}
          />

          {mostraEtapa2 && (
            <EtapaIATF
              titulo="2ª Inseminação (Repescagem)"
              corBadge="bg-secondary-brand text-primary-foreground"
              dataInseminacao={form.data_iatf2}
              onDataInseminacao={(v) => setForm((c) => ({ ...c, data_iatf2: v }))}
              touroNome={form.iatf2_touro_nome}
              onTouroNome={(v) => setForm((c) => ({ ...c, iatf2_touro_nome: v }))}
              touroRegistro={form.iatf2_touro_registro}
              onTouroRegistro={(v) => setForm((c) => ({ ...c, iatf2_touro_registro: v }))}
              semenPartida={form.iatf2_semen_partida}
              onSemenPartida={(v) => setForm((c) => ({ ...c, iatf2_semen_partida: v }))}
              semenCentral={form.iatf2_semen_central}
              onSemenCentral={(v) => setForm((c) => ({ ...c, iatf2_semen_central: v }))}
              inseminador={form.iatf2_inseminador}
              onInseminador={(v) => setForm((c) => ({ ...c, iatf2_inseminador: v }))}
              previsaoDiagnostico={prevDiag2}
              dataDiagnostico={form.data_diagnostico2}
              onDataDiagnostico={(v) => setForm((c) => ({ ...c, data_diagnostico2: v }))}
              resultado={form.resultado_diagnostico2}
              onResultado={(v) => setForm((c) => ({ ...c, resultado_diagnostico2: v }))}
            />
          )}

          {mostraEtapa3 && (
            <div className="rounded-lg border border-primary/25 bg-card p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary text-primary-foreground">
                  3ª Tentativa — Monta Natural
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.monta_natural}
                  onClick={() => setForm((c) => ({ ...c, monta_natural: !c.monta_natural }))}
                  className={cn(
                    "relative w-10 h-5 rounded-full transition-colors",
                    form.monta_natural ? "bg-primary" : "bg-border",
                  )}
                >
                  <span className={cn(
                    "absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform",
                    form.monta_natural ? "translate-x-[22px]" : "translate-x-0.5",
                  )} />
                </button>
              </div>
              {form.monta_natural && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Field label="Data da monta">
                      <input type="date" className="form-input h-10 text-sm" value={form.data_monta}
                        max={new Date().toISOString().slice(0, 10)}
                        onChange={(e) => setForm((c) => ({ ...c, data_monta: e.target.value }))} />
                    </Field>
                    <Field label="Touro reprodutor (nome)">
                      <input className="form-input h-10 text-sm" value={form.monta_touro_nome}
                        placeholder="Ex.: Touro Boss"
                        onChange={(e) => setForm((c) => ({ ...c, monta_touro_nome: e.target.value }))} />
                    </Field>
                    <Field label="Brinco do touro">
                      <input className="form-input h-10 text-sm" value={form.monta_touro_brinco}
                        placeholder="Ex.: 1234"
                        onChange={(e) => setForm((c) => ({ ...c, monta_touro_brinco: e.target.value }))} />
                    </Field>
                    <Field label={`Diagnóstico${prevDiag3 ? ` (previsão ${formatDateBR(prevDiag3)})` : ""}`}>
                      <input type="date" className="form-input h-10 text-sm" value={form.data_diagnostico3}
                        max={new Date().toISOString().slice(0, 10)}
                        onChange={(e) => setForm((c) => ({ ...c, data_diagnostico3: e.target.value }))} />
                    </Field>
                  </div>
                  <ResultadoChips value={form.resultado_diagnostico3}
                    onChange={(v) => setForm((c) => ({ ...c, resultado_diagnostico3: v }))} />
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[10.5px] uppercase tracking-wider text-muted-foreground font-bold block mb-1">{label}</span>
      {children}
    </label>
  );
}

function ResultadoChips({
  value, onChange,
}: { value: "" | "prenha" | "vazia"; onChange: (v: "" | "prenha" | "vazia") => void }) {
  const opts = [
    { v: "" as const, label: "Pendente", cls: "bg-card border-border text-muted-foreground" },
    { v: "prenha" as const, label: "Prenha ✓", cls: "bg-success/15 border-success text-success" },
    { v: "vazia" as const, label: "Vazia ✗", cls: "bg-danger/10 border-danger text-danger" },
  ];
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      <span className="text-[10.5px] uppercase tracking-wider text-muted-foreground font-bold self-center mr-1">Resultado:</span>
      {opts.map((o) => (
        <button key={o.v} type="button" onClick={() => onChange(o.v)}
          className={cn(
            "h-8 px-3 rounded-full border text-xs font-extrabold transition-colors",
            value === o.v ? o.cls + " ring-2 ring-offset-1" : "bg-card border-border text-muted-foreground hover:border-foreground/40",
          )}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function EtapaIATF(props: {
  titulo: string;
  corBadge: string;
  dataInseminacao: string; onDataInseminacao: (v: string) => void;
  touroNome: string; onTouroNome: (v: string) => void;
  touroRegistro: string; onTouroRegistro: (v: string) => void;
  semenPartida: string; onSemenPartida: (v: string) => void;
  semenCentral: string; onSemenCentral: (v: string) => void;
  inseminador: string; onInseminador: (v: string) => void;
  previsaoDiagnostico: string;
  dataDiagnostico: string; onDataDiagnostico: (v: string) => void;
  resultado: "" | "prenha" | "vazia";
  onResultado: (v: "" | "prenha" | "vazia") => void;
}) {
  return (
    <div className="rounded-lg border border-gold/30 bg-card p-3 space-y-2">
      <span className={cn("inline-block text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full", props.corBadge)}>
        {props.titulo}
      </span>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Field label="Data da inseminação">
          <input type="date" className="form-input h-10 text-sm" value={props.dataInseminacao}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => props.onDataInseminacao(e.target.value)} />
        </Field>
        <Field label="Inseminador / Veterinário">
          <input className="form-input h-10 text-sm" placeholder="Nome do responsável"
            value={props.inseminador} onChange={(e) => props.onInseminador(e.target.value)} />
        </Field>
        <Field label="Touro doador (nome)">
          <input className="form-input h-10 text-sm" placeholder="Ex.: REM Bismarck"
            value={props.touroNome} onChange={(e) => props.onTouroNome(e.target.value)} />
        </Field>
        <Field label="Registro do touro">
          <input className="form-input h-10 text-sm font-mono" placeholder="RGN/RGD"
            value={props.touroRegistro} onChange={(e) => props.onTouroRegistro(e.target.value)} />
        </Field>
        <Field label="Partida do sêmen">
          <input className="form-input h-10 text-sm font-mono" placeholder="Lote/partida"
            value={props.semenPartida} onChange={(e) => props.onSemenPartida(e.target.value)} />
        </Field>
        <Field label="Central / fornecedor">
          <input className="form-input h-10 text-sm" placeholder="Ex.: ABS, Alta, CRV"
            value={props.semenCentral} onChange={(e) => props.onSemenCentral(e.target.value)} />
        </Field>
      </div>
      <div className="pt-2 border-t border-border/60 space-y-2">
        <Field label={`Diagnóstico de prenhez${props.previsaoDiagnostico ? ` (previsão ${formatDateBR(props.previsaoDiagnostico)})` : " (≈ 30 dias após inseminação)"}`}>
          <input type="date" className="form-input h-10 text-sm" value={props.dataDiagnostico}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => props.onDataDiagnostico(e.target.value)} />
        </Field>
        <ResultadoChips value={props.resultado} onChange={props.onResultado} />
      </div>
    </div>
  );
}

export function loadManejoFromAnimal(a: {
  iatf?: boolean | null; data_iatf?: string | null;
  iatf_touro_nome?: string | null; iatf_touro_registro?: string | null;
  iatf_semen_partida?: string | null; iatf_semen_central?: string | null; iatf_inseminador?: string | null;
  data_diagnostico1?: string | null; resultado_diagnostico1?: "prenha" | "vazia" | null;
  data_iatf2?: string | null;
  iatf2_touro_nome?: string | null; iatf2_touro_registro?: string | null;
  iatf2_semen_partida?: string | null; iatf2_semen_central?: string | null; iatf2_inseminador?: string | null;
  data_diagnostico2?: string | null; resultado_diagnostico2?: "prenha" | "vazia" | null;
  monta_natural?: boolean | null; data_monta?: string | null;
  monta_touro_nome?: string | null; monta_touro_brinco?: string | null;
  data_diagnostico3?: string | null; resultado_diagnostico3?: "prenha" | "vazia" | null;
}): ManejoReprodutivoForm {
  return {
    iatf: !!a.iatf, data_iatf: a.data_iatf ?? "",
    iatf_touro_nome: a.iatf_touro_nome ?? "",
    iatf_touro_registro: a.iatf_touro_registro ?? "",
    iatf_semen_partida: a.iatf_semen_partida ?? "",
    iatf_semen_central: a.iatf_semen_central ?? "",
    iatf_inseminador: a.iatf_inseminador ?? "",
    data_diagnostico1: a.data_diagnostico1 ?? "",
    resultado_diagnostico1: (a.resultado_diagnostico1 ?? "") as "" | "prenha" | "vazia",
    data_iatf2: a.data_iatf2 ?? "",
    iatf2_touro_nome: a.iatf2_touro_nome ?? "",
    iatf2_touro_registro: a.iatf2_touro_registro ?? "",
    iatf2_semen_partida: a.iatf2_semen_partida ?? "",
    iatf2_semen_central: a.iatf2_semen_central ?? "",
    iatf2_inseminador: a.iatf2_inseminador ?? "",
    data_diagnostico2: a.data_diagnostico2 ?? "",
    resultado_diagnostico2: (a.resultado_diagnostico2 ?? "") as "" | "prenha" | "vazia",
    monta_natural: !!a.monta_natural,
    data_monta: a.data_monta ?? "",
    monta_touro_nome: a.monta_touro_nome ?? "",
    monta_touro_brinco: a.monta_touro_brinco ?? "",
    data_diagnostico3: a.data_diagnostico3 ?? "",
    resultado_diagnostico3: (a.resultado_diagnostico3 ?? "") as "" | "prenha" | "vazia",
  };
}

export function manejoFormToPatch(form: ManejoReprodutivoForm) {
  const sane = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  return {
    iatf: form.iatf,
    data_iatf: sane(form.data_iatf),
    iatf_touro_nome: form.iatf_touro_nome.trim() || null,
    iatf_touro_registro: form.iatf_touro_registro.trim() || null,
    iatf_semen_partida: form.iatf_semen_partida.trim() || null,
    iatf_semen_central: form.iatf_semen_central.trim() || null,
    iatf_inseminador: form.iatf_inseminador.trim() || null,
    data_diagnostico1: sane(form.data_diagnostico1),
    resultado_diagnostico1: form.resultado_diagnostico1 || null,
    data_iatf2: sane(form.data_iatf2),
    iatf2_touro_nome: form.iatf2_touro_nome.trim() || null,
    iatf2_touro_registro: form.iatf2_touro_registro.trim() || null,
    iatf2_semen_partida: form.iatf2_semen_partida.trim() || null,
    iatf2_semen_central: form.iatf2_semen_central.trim() || null,
    iatf2_inseminador: form.iatf2_inseminador.trim() || null,
    data_diagnostico2: sane(form.data_diagnostico2),
    resultado_diagnostico2: form.resultado_diagnostico2 || null,
    monta_natural: form.monta_natural,
    data_monta: sane(form.data_monta),
    monta_touro_nome: form.monta_touro_nome.trim() || null,
    monta_touro_brinco: form.monta_touro_brinco.trim() || null,
    data_diagnostico3: sane(form.data_diagnostico3),
    resultado_diagnostico3: form.resultado_diagnostico3 || null,
  };
}
