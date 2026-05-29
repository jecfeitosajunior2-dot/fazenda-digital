import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, History, Radio, Wifi, WifiOff, RefreshCw, UserPlus, Link2, Check, AlertCircle, RotateCw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import BottomNav from "@/components/BottomNav";
import BastaoStatus from "@/components/rfid/BastaoStatus";
import AnimalCard from "@/components/rfid/AnimalCard";
import AcaoForm, { type AcaoPayload } from "@/components/rfid/AcaoForm";
import BuscaManual from "@/components/rfid/BuscaManual";
import { useRfidReader, beepAndVibrate, type ReadEvent } from "@/hooks/useRfidReader";
import { useAnimalByRfid, type ModoBuscaAnimal } from "@/hooks/useAnimalByRfid";
import { obterGps, useRegistrarLeitura, usePendentesRfid } from "@/hooks/useRfidLeituras";
import { useVincularRfid } from "@/hooks/useVincularRfid";
import { flushPending } from "@/lib/sync";
import { toast } from "@/hooks/use-toast";
import {
  toastFailure,
  toastQueuedOffline,
  toastSuccessPersisted,
} from "@/lib/persist-toast";

type Origem = "leitura" | "manual";
interface IdentificadorAtivo {
  origem: Origem;
  modo: ModoBuscaAnimal;
  valor: string;
  detalhe?: string;
  at: number;
  vezes: number;
}

export default function RfidLeitura() {
  const reader = useRfidReader(["hid", "ble"]);
  const [ativo, setAtivo] = useState<IdentificadorAtivo | null>(null);
  const [flash, setFlash] = useState(false);
  const [online, setOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [ultimoRfidLido, setUltimoRfidLido] = useState<string | null>(null);
  const ativoRef = useRef<IdentificadorAtivo | null>(null);
  ativoRef.current = ativo;

  const pendentes = usePendentesRfid();
  const registrar = useRegistrarLeitura();
  const vincular = useVincularRfid();
  const animalQuery = useAnimalByRfid(ativo?.valor ?? null, ativo?.modo ?? "rfid");

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  useEffect(() => {
    reader.onRead(async (ev: ReadEvent) => {
      const valor = ev.parsed?.canonical ?? ev.raw;
      const detalhe = ev.parsed
        ? `País ${ev.parsed.country} · Animal ${ev.parsed.national}`
        : (ev.parsed === null ? "ID não reconhecido como FDX-B" : undefined);
      setUltimoRfidLido(valor);
      setAtivo((prev) => {
        if (prev && prev.origem === "leitura" && prev.valor === valor) {
          return { ...prev, at: Date.now(), vezes: prev.vezes + 1 };
        }
        return { origem: "leitura", modo: "rfid", valor, detalhe, at: Date.now(), vezes: 1 };
      });
      setFlash(true);
      setTimeout(() => setFlash(false), 600);
      const gps = await obterGps();
      registrar.mutate({ rfid: valor, animal_id: null, gps });
    });
  }, [reader, registrar]);

  function buscarManual(valor: string, modo: ModoBuscaAnimal) {
    setAtivo((prev) => {
      if (prev && prev.origem === "manual" && prev.modo === modo && prev.valor === valor) {
        return { ...prev, at: Date.now(), vezes: prev.vezes + 1 };
      }
      return {
        origem: "manual",
        modo,
        valor,
        detalhe: modo === "rfid" ? "Digitado manualmente" : "Nº interno do animal",
        at: Date.now(),
        vezes: 1,
      };
    });
    setFlash(true);
    setTimeout(() => setFlash(false), 600);
    beepAndVibrate();
  }

  function limpar() { setAtivo(null); }

  async function handleAcao(acao: AcaoPayload) {
    if (!ativo) return;
    const animal = animalQuery.data;
    const gps = await obterGps();
    const rfidParaLog = ativo.modo === "rfid"
      ? ativo.valor
      : (animal?.rfid_brinco ?? animal?.brinco ?? ativo.valor);
    try {
      const result = await registrar.mutateAsync({
        rfid: rfidParaLog,
        animal_id: animal?.id ?? null,
        acao,
        gps,
      });
      if (result.offline) {
        toastQueuedOffline();
        return;
      }
      const titulo =
        acao.tipo === "peso"
          ? "Peso confirmado no servidor"
          : acao.tipo === "vacina"
            ? "Leitura de vacinação gravada"
            : "Ocorrência gravada no servidor";
      toastSuccessPersisted(titulo);
    } catch (e) {
      toastFailure(String((e as Error)?.message ?? e));
    }
  }

  async function handleVincular() {
    const animal = animalQuery.data;
    if (!animal || !ultimoRfidLido) return;
    try {
      await vincular.mutateAsync({ animalId: animal.id, rfid: ultimoRfidLido });
      toast({ title: "RFID vinculado", description: `Animal #${animal.brinco} agora responde ao RFID.` });
    } catch (e) {
      toast({ title: "Falha ao vincular", description: String((e as Error)?.message ?? e), variant: "destructive" });
    }
  }

  async function sincronizar() {
    const r = await flushPending();
    toast({ title: "Sincronização", description: `${r.enviadas} enviadas, ${r.falhas} falharam.` });
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-muted/30 via-background to-background pb-32">
      {/* Flash sensorial fullscreen na leitura */}
      <AnimatePresence>
        {flash && (
          <motion.div
            className="fixed inset-0 z-[80] pointer-events-none flex items-center justify-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <div className="absolute inset-0 bg-success/25" />
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.4, opacity: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 20 }}
              className="relative w-28 h-28 rounded-full bg-success text-success-foreground flex items-center justify-center shadow-2xl"
            >
              <Check className="w-14 h-14" strokeWidth={3} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HEADER */}
      <header className="px-4 sm:px-8 pt-5 pb-4" style={{ background: "var(--gradient-primary)" }}>
        <div className="max-w-3xl mx-auto text-primary-foreground flex items-center gap-3">
          <Link to="/menu" aria-label="Voltar" className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] uppercase tracking-[0.2em] opacity-70 font-bold">Pasto</p>
            <h1 className="text-2xl font-extrabold leading-tight">Leitura RFID</h1>
          </div>
          <Link to="/rfid/historico" className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors" aria-label="Histórico">
            <History className="w-5 h-5" />
          </Link>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
        {/* Pílulas de status */}
        <BastaoStatus
          status={reader.status}
          device={reader.device}
          bleAvailable={reader.bleAvailable}
          online={online}
          onConnect={() => reader.connect().catch((e) => toast({ title: "Erro BLE", description: String(e?.message ?? e), variant: "destructive" }))}
          onDisconnect={reader.disconnect}
        />

        {/* Banner de pendências offline */}
        {pendentes > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 rounded-2xl border-2 border-gold/30 bg-gold/5 px-4 py-3"
          >
            <WifiOff className="w-5 h-5 text-gold shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-sm">{pendentes} registro{pendentes > 1 ? "s" : ""} offline</p>
              <p className="text-xs text-muted-foreground">Salvos no celular, prontos para subir.</p>
            </div>
            <Button size="sm" variant="outline" onClick={sincronizar} className="h-10 font-bold">
              <RefreshCw className="w-4 h-4 mr-1" /> Sincronizar
            </Button>
          </motion.div>
        )}

        {/* CONTEÚDO PRINCIPAL */}
        {!ativo ? (
          // ---------- ESTADO VAZIO: hero do bastão ----------
          <>
            <HeroLeitura conectado={reader.status === "conectado"} />
            <BuscaManual onBuscar={buscarManual} disabled={registrar.isPending} />
          </>
        ) : animalQuery.isLoading ? (
          <SkeletonAnimal />
        ) : animalQuery.data ? (
          // ---------- ANIMAL ENCONTRADO ----------
          <div className="space-y-3">
            <ChipLeitura ativo={ativo} />
            <AnimalCard animal={animalQuery.data} />

            {!animalQuery.data.rfid_brinco && ultimoRfidLido && ativo.modo === "brinco" && (
              <button
                onClick={handleVincular}
                disabled={vincular.isPending}
                className="w-full rounded-2xl border-2 border-secondary-brand/30 bg-secondary-brand/5 hover:bg-secondary-brand/10 px-4 py-3 flex items-center gap-3 text-left transition-colors"
              >
                <span className="w-10 h-10 rounded-xl bg-secondary-brand/15 text-secondary-brand flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5" />
                </span>
                <span className="flex-1 min-w-0">
                  <p className="font-extrabold text-sm">Vincular RFID a este animal</p>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">{ultimoRfidLido}</p>
                </span>
              </button>
            )}

            <AcaoForm onSubmit={handleAcao} onProximo={limpar} loading={registrar.isPending} />
          </div>
        ) : (
          // ---------- NÃO ENCONTRADO ----------
          <NaoEncontrado ativo={ativo} onTentarOutro={limpar} />
        )}
      </div>

      <BottomNav />
    </main>
  );
}

/* =================== Subcomponentes =================== */

function HeroLeitura({ conectado }: { conectado: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-[32px] bg-card border border-border/60 shadow-[0_30px_80px_-30px_hsl(var(--primary)/0.35)]"
    >
      {/* glow de fundo */}
      <div
        aria-hidden
        className="absolute inset-0 opacity-60"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 30%, hsl(var(--primary) / 0.12), transparent 70%)",
        }}
      />
      <div className="relative px-6 pt-10 pb-12 flex flex-col items-center text-center">
        {/* Ondas RFID */}
        <div className="relative w-44 h-44 flex items-center justify-center">
          {[0, 0.4, 0.8].map((delay) => (
            <motion.span
              key={`rfid-wave-${delay}`}
              className="absolute inset-0 rounded-full border-2 border-primary/40"
              animate={{ scale: [0.6, 1.25], opacity: [0.65, 0] }}
              transition={{ duration: 1.8, repeat: Infinity, delay, ease: "easeOut" }}
            />
          ))}
          <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-primary to-secondary-brand text-primary-foreground flex items-center justify-center shadow-[0_15px_40px_-10px_hsl(var(--primary)/0.6)]">
            <Radio className="w-11 h-11" strokeWidth={2.2} />
          </div>
        </div>

        <h2 className="mt-7 text-[26px] sm:text-3xl font-extrabold tracking-tight text-foreground leading-tight">
          {conectado ? "Aproxime do brinco" : "Pronto para ler"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground max-w-sm">
          {conectado
            ? "O animal aparece automaticamente assim que o bastão lê o brinco."
            : "Conecte o bastão ou use um leitor que emule teclado — funciona sem parear."}
        </p>
      </div>
    </motion.div>
  );
}

function ChipLeitura({ ativo }: { ativo: IdentificadorAtivo }) {
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <div className="flex items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-success/10 text-success text-[11px] font-extrabold uppercase tracking-wide">
          <Check className="w-3.5 h-3.5" /> {ativo.origem === "leitura" ? "Lido" : "Identificado"}
        </span>
        {ativo.vezes > 1 && (
          <span className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-gold/10 text-gold text-[11px] font-bold">
            <RotateCw className="w-3 h-3" /> {ativo.vezes}×
          </span>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground tabular-nums truncate">
        {ativo.valor}
      </p>
    </div>
  );
}

function NaoEncontrado({ ativo, onTentarOutro }: { ativo: IdentificadorAtivo; onTentarOutro: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      className="rounded-[28px] bg-card border-2 border-danger/30 p-6 text-center"
    >
      <div className="mx-auto w-16 h-16 rounded-2xl bg-danger/10 text-danger flex items-center justify-center mb-3">
        <AlertCircle className="w-8 h-8" />
      </div>
      <h3 className="text-xl font-extrabold">Animal não cadastrado</h3>
      <p className="text-sm text-muted-foreground mt-1 mb-1">
        Ninguém na sua fazenda responde por
      </p>
      <p className="font-extrabold text-lg tabular-nums break-all mb-5">{ativo.valor}</p>
      <Link to={`/rebanho?novo=1&${ativo.modo === "rfid" ? "rfid" : "brinco"}=${encodeURIComponent(ativo.valor)}`}>
        <Button className="w-full h-14 text-base font-extrabold rounded-2xl" style={{ background: "var(--gradient-primary)" }}>
          <UserPlus className="w-5 h-5 mr-2" /> Cadastrar agora
        </Button>
      </Link>
      <Button variant="outline" className="w-full h-12 mt-2 font-bold rounded-2xl" onClick={onTentarOutro}>
        Tentar outro
      </Button>
    </motion.div>
  );
}

function SkeletonAnimal() {
  return (
    <div className="rounded-[28px] bg-card border border-border/60 p-6 animate-pulse space-y-4">
      <div className="flex items-center gap-4">
        <div className="w-20 h-20 rounded-3xl bg-muted" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-16 bg-muted rounded" />
          <div className="h-10 w-44 bg-muted rounded" />
          <div className="h-3 w-24 bg-muted rounded" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 bg-muted rounded-2xl" />
        <div className="h-20 bg-muted rounded-2xl" />
      </div>
    </div>
  );
}
