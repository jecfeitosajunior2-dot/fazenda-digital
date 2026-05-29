import { FormEvent, useMemo, useState } from "react";
import { Search, Syringe, Save, X, ChevronLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import BottomNav from "@/components/BottomNav";
import { EmptyState } from "@/components/States";
import { notifyPersistOutcome } from "@/lib/persist-toast";
import { cn } from "@/lib/utils";
import { useFazendaLocalData, formatDateBR, type AnimalLocal } from "@/lib/local-store";
import ManejoReprodutivoCard, {
  EMPTY_MANEJO_FORM,
  loadManejoFromAnimal,
  manejoFormToPatch,
  type ManejoReprodutivoForm,
} from "@/components/ManejoReprodutivoCard";

export default function ManejoReprodutivoPage() {
  const navigate = useNavigate();
  const { data, updateAnimal } = useFazendaLocalData();
  const [busca, setBusca] = useState("");
  const [animalId, setAnimalId] = useState<string | null>(null);
  const [form, setForm] = useState<ManejoReprodutivoForm>(EMPTY_MANEJO_FORM);

  const matrizes = useMemo(
    () => data.animais.filter(
      (a) => a.sexo === "femea" && (a.categoria === "Vaca" || a.categoria === "Novilha") && a.status === "ativo",
    ),
    [data.animais],
  );

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    if (!t) return matrizes;
    return matrizes.filter((a) =>
      [a.brinco, a.raca, a.rfid_brinco, a.lote].filter(Boolean).some((v) => String(v).toLowerCase().includes(t)),
    );
  }, [busca, matrizes]);

  const animal = useMemo(() => matrizes.find((a) => a.id === animalId) ?? null, [animalId, matrizes]);

  function abrir(a: AnimalLocal) {
    setAnimalId(a.id);
    setForm(loadManejoFromAnimal(a));
  }

  function fechar() {
    setAnimalId(null);
    setForm(EMPTY_MANEJO_FORM);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!animal) return;
    const outcome = await updateAnimal(animal.id, manejoFormToPatch(form));
    notifyPersistOutcome(outcome, {
      persistedTitle: "Manejo reprodutivo confirmado no servidor",
      persistedDescription: `Brinco ${animal.brinco}`,
    });
    if (outcome.status === "persisted" || outcome.status === "queued") {
      fechar();
    }
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-6 pt-9 pb-7 sm:px-10" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-4xl mx-auto text-primary-foreground">
          <button onClick={() => navigate("/")} className="inline-flex items-center gap-1 text-sm opacity-85 hover:opacity-100 mb-2">
            <ChevronLeft className="w-4 h-4" /> Início
          </button>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm opacity-80 font-medium flex items-center gap-2">
                <Syringe className="w-4 h-4" /> Ferramenta de manejo
              </p>
              <h1 className="text-3xl font-extrabold leading-tight">Manejo Reprodutivo</h1>
              <p className="text-sm opacity-85 mt-1">
                IATF, repescagem e monta natural — selecione a matriz para registrar o ciclo.
              </p>
            </div>
          </div>
        </div>
      </header>

      <section className="max-w-4xl mx-auto px-4 sm:px-8 -mt-3 space-y-4">
        {!animal ? (
          <>
            <div className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar matriz por brinco, RFID, raça ou lote"
                  className="form-input pl-10"
                />
              </div>
              <p className="text-[11px] text-muted-foreground mt-2">
                Apenas vacas e novilhas ativas aparecem aqui.
              </p>
            </div>

            <div className="space-y-3">
              {filtradas.length === 0 ? (
                <EmptyState
                  icon={<Syringe className="w-10 h-10" />}
                  title="Nenhuma matriz disponível"
                  message="Cadastre vacas ou novilhas no Rebanho para começar a registrar manejo reprodutivo."
                />
              ) : filtradas.map((a) => {
                const ultimo = ultimoEvento(a);
                return (
                  <button
                    key={a.id}
                    onClick={() => abrir(a)}
                    className="w-full text-left bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] flex items-center gap-3 hover:border-gold/50 transition-colors"
                  >
                    <div className="w-12 h-12 rounded-xl bg-gold/15 text-gold flex items-center justify-center shrink-0">
                      <Syringe className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-extrabold text-foreground">Brinco {a.brinco}</h3>
                        <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[11px] font-bold">{a.categoria}</span>
                        {a.status_reprodutivo && (
                          <span className="px-2 py-0.5 rounded-full bg-secondary-brand/15 text-secondary-brand text-[11px] font-bold">
                            {a.status_reprodutivo}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        {a.raca || "Sem raça"} {a.lote ? `· ${a.lote}` : ""}
                      </p>
                      {ultimo && (
                        <p className="text-[11px] text-foreground/70 mt-1">
                          Último: <strong>{ultimo.label}</strong> · {formatDateBR(ultimo.data)}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-gold whitespace-nowrap">
                      Registrar →
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-4 shadow-[var(--shadow-card)] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-extrabold text-foreground">
                  Brinco {animal.brinco}
                </h2>
                <p className="text-sm text-muted-foreground truncate">
                  {animal.categoria} · {animal.raca || "Sem raça"} {animal.lote ? `· ${animal.lote}` : ""}
                </p>
              </div>
              <button type="button" onClick={fechar} className="w-9 h-9 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>

            <ManejoReprodutivoCard form={form} setForm={setForm} />

            <button className="w-full h-12 rounded-xl bg-primary text-primary-foreground font-extrabold hover:bg-primary-light transition-colors inline-flex items-center justify-center gap-2">
              <Save className="w-5 h-5" /> Salvar manejo reprodutivo
            </button>
          </form>
        )}
      </section>

      <BottomNav />
    </main>
  );
}

function ultimoEvento(a: AnimalLocal): { label: string; data: string } | null {
  const ev: Array<{ label: string; data?: string | null }> = [
    { label: "Diagnóstico 3", data: a.data_diagnostico3 },
    { label: "Monta natural", data: a.data_monta },
    { label: "Diagnóstico 2", data: a.data_diagnostico2 },
    { label: "2ª IATF", data: a.data_iatf2 },
    { label: "Diagnóstico 1", data: a.data_diagnostico1 },
    { label: "1ª IATF", data: a.data_iatf },
  ];
  for (const e of ev) if (e.data) return { label: e.label, data: e.data };
  return null;
}
