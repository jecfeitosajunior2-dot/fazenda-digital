import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Hash, Search, Tag, X, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ModoBuscaAnimal } from "@/hooks/useAnimalByRfid";

/**
 * Campo único e inteligente para identificar animal sem bastão.
 *
 * Resiliência (uso com luva, dedo sujo, leitor que enviou lixo):
 *  - Aceita letras/espaços/pontuação no que o usuário digita
 *  - Sanitiza para mostrar/buscar:
 *      RFID (≥15 dígitos)  → SOMENTE dígitos
 *      Nº interno          → alfanumérico maiúsculo, sem espaços/símbolos
 *  - Detecção automática do modo conforme tamanho de dígitos
 *  - Validação visível: muito curto, muito longo, ou caracteres inválidos
 *
 * Foco automático para uso com luva:
 *  - Foca ao abrir
 *  - Re-foca se o usuário "perder" o input (clique fora)
 *  - Re-foca após cada submit (próxima leitura imediata)
 */
interface Props {
  onBuscar: (identificador: string, modo: ModoBuscaAnimal) => void;
  disabled?: boolean;
}

const MAX_DIGITS_RFID = 15; // ISO 11784/11785: até 15 dígitos decimais
const MIN_LEN_INTERNO = 1;
const MAX_LEN_INTERNO = 12;

function sanitizar(raw: string): { display: string; modo: ModoBuscaAnimal; final: string } {
  // Tira espaços, pontuações e separadores comuns logo de cara
  const limpo = raw.replace(/[\s.\-_/\\]+/g, "");
  const apenasDigitos = limpo.replace(/\D/g, "");
  const pareceRfid = apenasDigitos.length >= 12; // já cai no modo RFID quando tá quase lá

  if (pareceRfid) {
    const truncado = apenasDigitos.slice(0, MAX_DIGITS_RFID);
    return { display: truncado, modo: "rfid", final: truncado };
  }
  // Nº interno: aceita letra+número, normaliza pra maiúsculo
  const interno = limpo.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, MAX_LEN_INTERNO);
  return { display: interno, modo: "brinco", final: interno };
}

function validar(final: string, modo: ModoBuscaAnimal): string | null {
  if (!final) return null;
  if (modo === "rfid") {
    if (final.length < MAX_DIGITS_RFID) return `Faltam ${MAX_DIGITS_RFID - final.length} dígito(s) para o RFID completo`;
    return null;
  }
  if (final.length < MIN_LEN_INTERNO) return "Digite ao menos 1 caractere";
  return null;
}

export default function BuscaManual({ onBuscar, disabled }: Props) {
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const { display, modo, final } = useMemo(() => sanitizar(valor), [valor]);
  const erro = useMemo(() => validar(final, modo), [final, modo]);
  const podeBuscar = !!final && !erro && !disabled;

  // Foca ao abrir + mantém foco mesmo após cliques fora (uso com luva).
  useEffect(() => {
    if (!aberto) return;
    const focar = () => inputRef.current?.focus();
    focar();
    // Se o usuário (ou a UI) perder o foco, devolve em 200ms.
    const onBlur = () => window.setTimeout(focar, 200);
    const el = inputRef.current;
    el?.addEventListener("blur", onBlur);
    return () => el?.removeEventListener("blur", onBlur);
  }, [aberto]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    // Sempre guarda já a versão sanitizada para o usuário ver feedback imediato
    setValor(sanitizar(e.target.value).display);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!podeBuscar) return;
    onBuscar(final, modo);
    setValor("");
    // Mantém aberto e foca de novo para a próxima leitura
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  if (!aberto) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setAberto(true)}
        className="mx-auto block text-sm font-bold text-primary underline-offset-4 hover:underline disabled:opacity-50"
      >
        Identificar sem bastão
      </button>
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        className="rounded-[24px] bg-card border-2 border-border/60 p-4 shadow-[0_10px_30px_-12px_hsl(var(--primary)/0.2)]"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Search className="w-4 h-4" />
            </span>
            <p className="font-extrabold text-sm">Identificar manualmente</p>
          </div>
          <button
            type="button"
            onClick={() => { setAberto(false); setValor(""); }}
            className="w-9 h-9 rounded-full hover:bg-muted flex items-center justify-center"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <Input
              ref={inputRef}
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              enterKeyHint="search"
              value={display}
              onChange={handleChange}
              placeholder="Digite o número"
              aria-invalid={!!erro}
              className={`h-16 text-2xl font-extrabold text-center tabular-nums border-2 pr-28 transition-colors ${
                erro ? "border-danger/50 focus-visible:ring-danger/30" : ""
              }`}
            />
            {display && (
              <span
                className={`absolute right-3 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 h-8 px-2.5 rounded-full text-[11px] font-bold ${
                  modo === "rfid"
                    ? "bg-primary/10 text-primary"
                    : "bg-secondary-brand/10 text-secondary-brand"
                }`}
              >
                {modo === "rfid" ? (
                  <><Hash className="w-3.5 h-3.5" /> RFID</>
                ) : (
                  <><Tag className="w-3.5 h-3.5" /> Nº interno</>
                )}
              </span>
            )}
          </div>

          {/* Linha de feedback: contador + erro */}
          <div className="flex items-center justify-between gap-2 px-1 min-h-[18px]">
            {erro ? (
              <p className="text-[11px] font-bold text-danger flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> {erro}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                15 dígitos = RFID · letra/número curto = nº interno
              </p>
            )}
            {display && (
              <span className={`text-[11px] tabular-nums font-bold ${erro ? "text-danger" : "text-muted-foreground"}`}>
                {display.length}/{modo === "rfid" ? MAX_DIGITS_RFID : MAX_LEN_INTERNO}
              </span>
            )}
          </div>

          <Button
            type="submit"
            disabled={!podeBuscar}
            className="w-full h-14 text-base font-extrabold rounded-2xl"
            style={{ background: "var(--gradient-primary)" }}
          >
            <Search className="w-5 h-5 mr-2" /> Buscar animal
          </Button>
        </form>
      </motion.div>
    </AnimatePresence>
  );
}
