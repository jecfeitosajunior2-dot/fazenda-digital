import { useState } from "react";
import { Scale, Syringe, AlertTriangle, ArrowRight, Loader2, X, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export type AcaoTipo = "peso" | "vacina" | "ocorrencia";

export interface AcaoPayload {
  tipo: AcaoTipo;
  peso?: number;
  vacina?: string;
  observacao?: string;
}

interface Props {
  onSubmit: (p: AcaoPayload) => Promise<void> | void;
  onProximo: () => void;
  loading?: boolean;
}

/**
 * Barra de ações fixa no rodapé, estilo "control-center":
 *   • Três ações principais com cor-código (Pesar/Vacinar/Ocorrência)
 *   • Botão fantasma "Próximo animal"
 *   • Ao tocar: abre sheet inferior com input gigante e teclado nativo
 */
export default function AcaoForm({ onSubmit, onProximo, loading }: Props) {
  const [aba, setAba] = useState<AcaoTipo | null>(null);
  const [peso, setPeso] = useState("");
  const [vacina, setVacina] = useState("");
  const [obs, setObs] = useState("");

  function reset() {
    setAba(null);
    setPeso("");
    setVacina("");
    setObs("");
  }

  async function handleSubmit() {
    if (aba === "peso") {
      const n = Number(peso.replace(",", "."));
      if (!n || n <= 0) return;
      await onSubmit({ tipo: "peso", peso: n });
    } else if (aba === "vacina") {
      if (!vacina.trim()) return;
      await onSubmit({ tipo: "vacina", vacina: vacina.trim() });
    } else if (aba === "ocorrencia") {
      if (!obs.trim()) return;
      await onSubmit({ tipo: "ocorrencia", observacao: obs.trim() });
    }
    reset();
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-2.5">
        <ActionTile
          icon={<Scale className="w-7 h-7" strokeWidth={2.2} />}
          label="Pesar"
          tone="primary"
          onClick={() => setAba("peso")}
        />
        <ActionTile
          icon={<Syringe className="w-7 h-7" strokeWidth={2.2} />}
          label="Vacina"
          tone="success"
          onClick={() => setAba("vacina")}
        />
        <ActionTile
          icon={<AlertTriangle className="w-7 h-7" strokeWidth={2.2} />}
          label="Ocorrência"
          tone="gold"
          onClick={() => setAba("ocorrencia")}
        />
      </div>
      <button
        type="button"
        onClick={onProximo}
        className="w-full mt-2.5 h-14 rounded-2xl border-2 border-dashed border-border text-muted-foreground hover:bg-muted/40 hover:text-foreground font-bold flex items-center justify-center gap-2 text-base transition-colors"
      >
        Próximo animal <ArrowRight className="w-5 h-5" />
      </button>

      {/* Bottom sheet de entrada */}
      <AnimatePresence>
        {aba && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-end justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              aria-label="Fechar"
              onClick={() => !loading && reset()}
              className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
            />
            <motion.div
              key={aba}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="relative w-full max-w-2xl bg-card rounded-t-[32px] shadow-2xl px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            >
              <div className="mx-auto w-12 h-1.5 rounded-full bg-border mb-4" />
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xl font-extrabold flex items-center gap-2">
                  {aba === "peso" && <><Scale className="w-5 h-5 text-primary" /> Registrar peso</>}
                  {aba === "vacina" && <><Syringe className="w-5 h-5 text-success" /> Aplicar vacina</>}
                  {aba === "ocorrencia" && <><AlertTriangle className="w-5 h-5 text-gold" /> Ocorrência</>}
                </h3>
                <button
                  onClick={() => !loading && reset()}
                  className="w-10 h-10 rounded-full hover:bg-muted flex items-center justify-center"
                  aria-label="Cancelar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {aba === "peso" && (
                <div className="space-y-2">
                  <Input
                    type="number"
                    inputMode="decimal"
                    autoFocus
                    value={peso}
                    onChange={(e) => setPeso(e.target.value)}
                    placeholder="0"
                    className="h-24 text-5xl font-extrabold text-center tabular-nums border-2"
                  />
                  <p className="text-center text-sm text-muted-foreground font-bold">quilogramas</p>
                </div>
              )}
              {aba === "vacina" && (
                <Input
                  autoFocus
                  value={vacina}
                  onChange={(e) => setVacina(e.target.value)}
                  placeholder="Ex: Aftosa 2025/1"
                  className="h-16 text-lg font-bold border-2"
                />
              )}
              {aba === "ocorrencia" && (
                <Textarea
                  autoFocus
                  value={obs}
                  onChange={(e) => setObs(e.target.value)}
                  placeholder="Mancando, ferida, magreza, etc."
                  rows={4}
                  className="text-base border-2"
                />
              )}

              <Button
                className="w-full mt-4 h-16 text-lg font-extrabold rounded-2xl"
                style={{ background: "var(--gradient-primary)" }}
                onClick={handleSubmit}
                disabled={loading}
              >
                {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : (
                  <><Check className="w-6 h-6 mr-2" /> Salvar</>
                )}
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function ActionTile({
  icon,
  label,
  tone,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  tone: "primary" | "success" | "gold";
  onClick: () => void;
}) {
  const styles = {
    primary: "bg-primary text-primary-foreground hover:brightness-110",
    success: "bg-success text-success-foreground hover:brightness-110",
    gold: "bg-gold text-foreground hover:brightness-110",
  }[tone];
  return (
    <button
      onClick={onClick}
      className={`h-24 rounded-3xl flex flex-col items-center justify-center gap-1.5 font-extrabold text-sm shadow-[0_8px_20px_-8px_hsl(var(--primary)/0.4)] active:scale-[0.97] transition-all ${styles}`}
    >
      {icon}
      <span className="uppercase tracking-wide text-xs">{label}</span>
    </button>
  );
}
