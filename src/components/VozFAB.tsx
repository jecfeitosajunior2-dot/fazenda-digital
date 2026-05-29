import { useEffect, useRef, useState } from "react";
import { Mic, Square, Send, X, Loader2, AlertCircle, Check, Volume2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { toastQueuedOffline, toastSuccessPersisted } from "@/lib/persist-toast";
import { cn } from "@/lib/utils";
import { enqueueMutation } from "@/lib/offline-db";
import { flushPending } from "@/lib/sync";
import { salvarLancamentoVoz, type IntencaoVoz } from "@/lib/voz-salvar";

/**
 * Botão de Voz / Caderno de Campo — versão "à prova de pecuarista".
 *
 * Decisões para usuários com baixa alfabetização e em condições adversas:
 *  1. Push-to-talk gigante (igual áudio do WhatsApp) — sem pensar.
 *  2. Transcrição ao vivo via Web Speech API (quando disponível) — feedback imediato.
 *  3. TTS (síntese de voz) lê o cartão de confirmação — quem não lê, escuta.
 *  4. Cartão visual com emojis e frases naturais ("R$ 320 a arroba" e não "R$/arroba").
 *  5. Offline-first: se a rede falhar, salva na fila local e sincroniza depois.
 *  6. Nunca grava sozinho — sempre exige toque humano em "Salvar".
 */

type Intencao = IntencaoVoz;

const TIPO_LABEL: Record<Intencao["tipo"], { icon: string; nome: string }> = {
  venda: { icon: "🐂", nome: "Venda" },
  pesagem: { icon: "⚖️", nome: "Pesagem" },
  vacina: { icon: "💉", nome: "Vacina" },
  cobertura: { icon: "🐄", nome: "Cobertura" },
  desconhecido: { icon: "❓", nome: "Não entendi" },
};

// ============= Helpers de fala =============

function falar(texto: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = "pt-BR";
    u.rate = 0.95;
    u.pitch = 1;
    window.speechSynthesis.speak(u);
  } catch {
    // se TTS falhar, segue a vida — é só feedback opcional
  }
}

function pararFala() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* noop */
    }
  }
}

function resumoFalado(intencao: Intencao): string {
  const t = intencao.tipo;
  if (t === "venda") {
    const v = intencao.venda ?? {};
    const partes: string[] = ["Você vendeu"];
    if (v.qtd_cabecas) partes.push(`${v.qtd_cabecas} cabeças`);
    if (v.comprador) partes.push(`para ${v.comprador}`);
    if (v.preco_arroba) partes.push(`a ${v.preco_arroba} reais a arroba`);
    return `${partes.join(" ")}. Está correto? Toque em salvar para confirmar.`;
  }
  if (t === "pesagem") {
    const p = intencao.pesagem ?? {};
    return `Você pesou o brinco ${p.brinco ?? ""}, ${p.peso_kg ?? ""} quilos. Está correto?`;
  }
  if (t === "vacina") {
    const va = intencao.vacina ?? {};
    return `Você aplicou ${va.produto ?? "vacina"}${
      va.brinco ? ` no brinco ${va.brinco}` : va.lote_nome ? ` no lote ${va.lote_nome}` : ""
    }. Está correto?`;
  }
  if (t === "cobertura") {
    const c = intencao.cobertura ?? {};
    return `Cobertura da matriz ${c.brinco_matriz ?? ""}. Está correto?`;
  }
  return intencao.resumo_humano ?? "Não consegui entender. Tente falar de novo.";
}

// ============= FAB =============

export function VozFAB() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        onClick={() => setAberto(true)}
        aria-label="Falar com a fazenda"
        className="fixed bottom-24 right-4 z-40 h-16 w-16 rounded-full bg-primary text-primary-foreground shadow-lg hover:scale-105 transition-transform flex flex-col items-center justify-center gap-0.5 ring-4 ring-primary/20"
      >
        <Mic className="h-6 w-6" strokeWidth={2.5} />
        <span className="text-[9px] font-bold uppercase tracking-wider">Falar</span>
      </button>
      <VozDialog aberto={aberto} onFechar={() => setAberto(false)} />
    </>
  );
}

// ============= Dialog =============

function VozDialog({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const [estado, setEstado] = useState<
    "inicial" | "gravando" | "processando" | "confirmar" | "salvando"
  >("inicial");
  const [texto, setTexto] = useState("");
  const [transcricao, setTranscricao] = useState("");
  const [transcricaoAoVivo, setTranscricaoAoVivo] = useState("");
  const [intencao, setIntencao] = useState<Intencao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [microfoneOk, setMicrofoneOk] = useState<boolean | null>(null);
  const [online, setOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const liveRecRef = useRef<any>(null);

  useEffect(() => {
    if (!aberto) {
      setEstado("inicial");
      setTexto("");
      setTranscricao("");
      setTranscricaoAoVivo("");
      setIntencao(null);
      setErro(null);
      pararFala();
    }
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMicrofoneOk(false);
    } else {
      setMicrofoneOk(true);
    }
  }, [aberto]);

  useEffect(() => {
    function up() {
      setOnline(true);
    }
    function down() {
      setOnline(false);
    }
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  function iniciarTranscricaoAoVivo() {
    setTranscricaoAoVivo("");
    const SR =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    try {
      const sr = new SR();
      sr.lang = "pt-BR";
      sr.continuous = true;
      sr.interimResults = true;
      sr.onresult = (ev: any) => {
        let txt = "";
        for (let i = 0; i < ev.results.length; i++) {
          txt += ev.results[i][0].transcript;
        }
        setTranscricaoAoVivo(txt);
      };
      sr.onerror = () => {
        /* ignora — é só preview visual */
      };
      sr.start();
      liveRecRef.current = sr;
    } catch {
      /* silently ignora */
    }
  }

  function pararTranscricaoAoVivo() {
    try {
      liveRecRef.current?.stop?.();
    } catch {
      /* noop */
    }
    liveRecRef.current = null;
  }

  async function iniciarGravacao() {
    setErro(null);
    pararFala();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        pararTranscricaoAoVivo();
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size < 800) {
          setErro("Áudio muito curto. Segure o botão e fale.");
          setEstado("inicial");
          return;
        }
        await processarAudio(blob);
      };
      rec.start();
      recRef.current = rec;
      setEstado("gravando");
      iniciarTranscricaoAoVivo();
    } catch (e) {
      console.error(e);
      setMicrofoneOk(false);
      setErro("Microfone indisponível. Use a caixa de texto abaixo.");
      setEstado("inicial");
    }
  }

  function pararGravacao() {
    const rec = recRef.current;
    if (rec && rec.state === "recording") {
      rec.stop();
      setEstado("processando");
    }
  }

  async function processarAudio(blob: Blob) {
    setEstado("processando");
    try {
      const base64 = await blobToBase64(blob);
      const { data, error } = await supabase.functions.invoke("voz-lancamento", {
        body: { audioBase64: base64, mimeType: blob.type },
      });
      if (error) throw error;
      lidarResposta(data);
    } catch (e) {
      console.error(e);
      setErro(mensagemErro(e));
      setEstado("inicial");
    }
  }

  async function processarTexto() {
    if (!texto.trim()) return;
    setEstado("processando");
    setErro(null);
    try {
      const { data, error } = await supabase.functions.invoke("voz-lancamento", {
        body: { texto: texto.trim() },
      });
      if (error) throw error;
      lidarResposta(data);
    } catch (e) {
      console.error(e);
      setErro(mensagemErro(e));
      setEstado("inicial");
    }
  }

  function lidarResposta(data: { transcricao?: string; intencao?: Intencao; error?: string }) {
    if (data.error) {
      setErro(data.error);
      setEstado("inicial");
      return;
    }
    setTranscricao(data.transcricao ?? texto);
    setIntencao(data.intencao ?? null);
    setEstado("confirmar");
    // Lê de volta para confirmação auditiva
    if (data.intencao) falar(resumoFalado(data.intencao));
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-w-md p-0 gap-0 overflow-hidden">
        <DialogTitle className="sr-only">Caderno de Campo por Voz</DialogTitle>
        <div className="bg-primary text-primary-foreground p-4 flex items-center gap-3">
          <Mic className="h-5 w-5" />
          <div className="flex-1">
            <h2 className="font-bold text-lg leading-tight">Caderno de Campo</h2>
            <p className="text-xs text-primary-foreground/80">
              Fale o que aconteceu. Eu anoto pra você confirmar.
            </p>
          </div>
          {!online && (
            <span
              className="flex items-center gap-1 text-[10px] bg-white/15 px-2 py-1 rounded-full"
              title="Sem internet — vai salvar quando voltar"
            >
              <WifiOff className="h-3 w-3" /> Offline
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              pararFala();
              onFechar();
            }}
            className="text-primary-foreground hover:bg-white/10 h-8 w-8"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {erro && (
            <div className="flex items-start gap-2 p-3 bg-destructive/10 text-destructive rounded-lg text-sm">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{erro}</span>
            </div>
          )}

          {(estado === "inicial" || estado === "gravando") && (
            <>
              {microfoneOk !== false && (
                <div className="flex flex-col items-center py-6">
                  <button
                    onPointerDown={iniciarGravacao}
                    onPointerUp={pararGravacao}
                    onPointerLeave={() => {
                      if (estado === "gravando") pararGravacao();
                    }}
                    className={cn(
                      "h-32 w-32 rounded-full flex items-center justify-center transition-all select-none touch-none",
                      estado === "gravando"
                        ? "bg-destructive scale-110 ring-8 ring-destructive/30 animate-pulse"
                        : "bg-primary hover:scale-105 ring-4 ring-primary/20",
                    )}
                  >
                    {estado === "gravando" ? (
                      <Square className="h-12 w-12 text-white" fill="currentColor" />
                    ) : (
                      <Mic className="h-14 w-14 text-white" strokeWidth={2.5} />
                    )}
                  </button>
                  <p className="mt-4 text-sm font-semibold text-center">
                    {estado === "gravando" ? "Solte para enviar" : "Aperte e segure pra falar"}
                  </p>
                  <p className="text-xs text-muted-foreground text-center mt-1 max-w-[260px]">
                    Ex: "Vendi 12 bois pro Zé a 320 a arroba, peso médio 18@"
                  </p>

                  {/* Transcrição em tempo real */}
                  {estado === "gravando" && transcricaoAoVivo && (
                    <div className="mt-4 w-full bg-muted/60 border-2 border-dashed border-primary/30 rounded-lg p-3 min-h-[60px]">
                      <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1">
                        Estou ouvindo…
                      </p>
                      <p className="text-base font-medium leading-snug">
                        {transcricaoAoVivo}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-[10px] uppercase">
                  <span className="bg-background px-2 text-muted-foreground">ou digite</span>
                </div>
              </div>

              <div className="space-y-2">
                <Textarea
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Ex: Pesei o brinco 47, deu 480 quilos"
                  className="min-h-[80px] text-base"
                />
                <Button onClick={processarTexto} disabled={!texto.trim()} className="w-full h-11">
                  <Send className="h-4 w-4 mr-2" /> Enviar
                </Button>
              </div>
            </>
          )}

          {estado === "processando" && (
            <div className="flex flex-col items-center py-12">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <p className="mt-3 text-sm font-medium">Entendendo o que você falou…</p>
            </div>
          )}

          {estado === "confirmar" && intencao && (
            <CartaoConfirmacao
              transcricao={transcricao}
              intencao={intencao}
              online={online}
              onIntencaoChange={setIntencao}
              onCancelar={() => {
                pararFala();
                setEstado("inicial");
                setIntencao(null);
                setTexto("");
                setTranscricao("");
                setTranscricaoAoVivo("");
              }}
              onSalvarComeco={() => {
                pararFala();
                setEstado("salvando");
              }}
              onSalvarFim={(ok) => {
                if (ok) onFechar();
                else setEstado("confirmar");
              }}
            />
          )}

          {estado === "salvando" && (
            <div className="flex flex-col items-center py-12">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
              <p className="mt-3 text-sm font-medium">Salvando…</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ============= Cartão de Confirmação =============

function CartaoConfirmacao({
  transcricao,
  intencao,
  online,
  onIntencaoChange,
  onCancelar,
  onSalvarComeco,
  onSalvarFim,
}: {
  transcricao: string;
  intencao: Intencao;
  online: boolean;
  onIntencaoChange: (i: Intencao) => void;
  onCancelar: () => void;
  onSalvarComeco: () => void;
  onSalvarFim: (ok: boolean) => void;
}) {
  const { data: fazenda } = useFazendaAtual();
  const qc = useQueryClient();
  const tipo = intencao.tipo;
  const meta = TIPO_LABEL[tipo];

  if (tipo === "desconhecido") {
    return (
      <div className="space-y-4">
        <div className="text-center py-4">
          <div className="text-5xl mb-2">{meta.icon}</div>
          <p className="font-semibold text-lg">
            {intencao.resumo_humano ?? "Não entendi."}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            Você falou: <em>"{transcricao}"</em>
          </p>
        </div>
        <Button onClick={onCancelar} variant="outline" className="w-full h-12 text-base">
          🎤 Falar de novo
        </Button>
      </div>
    );
  }

  async function salvar() {
    if (!fazenda?.id) {
      toast.error("Fazenda não encontrada.");
      return;
    }
    onSalvarComeco();

    // 1) Online: salva direto
    if (online && navigator.onLine) {
      const r = await salvarLancamentoVoz(fazenda.id, intencao);
      if (r.ok) {
        toastSuccessPersisted(`${meta.nome} confirmado no servidor`);
        falar(`${meta.nome} confirmado no servidor.`);
        qc.invalidateQueries();
        onSalvarFim(true);
        return;
      }
      if (r.motivo === "validacao" || r.motivo === "nao_encontrado") {
        toast.error(r.mensagem ?? "Erro ao salvar.");
        onSalvarFim(false);
        return;
      }
      // Falha de rede → cai pro modo offline
    }

    // 2) Offline / falha de rede: enfileira e sincroniza depois
    try {
      await enfileirarOffline(fazenda.id, intencao);
      toastQueuedOffline();
      falar(`${meta.nome} enviado para sincronização.`);
      // tenta um sync logo, caso a rede tenha voltado
      void flushPending();
      onSalvarFim(true);
    } catch (e) {
      console.error(e);
      toast.error(mensagemErro(e));
      onSalvarFim(false);
    }
  }

  function reler() {
    falar(resumoFalado(intencao));
  }

  return (
    <div className="space-y-4">
      <div className="bg-muted/50 p-3 rounded-lg">
        <p className="text-[11px] uppercase font-semibold text-muted-foreground mb-1">
          Você falou
        </p>
        <p className="text-sm italic">"{transcricao}"</p>
      </div>

      <div className="border-2 border-primary/40 rounded-2xl p-5 bg-primary/5 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="text-5xl">{meta.icon}</div>
          <div className="flex-1">
            <h3 className="font-bold text-2xl">{meta.nome}</h3>
            <p className="text-xs text-muted-foreground">
              Confirme os dados antes de salvar
            </p>
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={reler}
            title="Ouvir de novo"
            className="h-10 w-10 shrink-0"
          >
            <Volume2 className="h-5 w-5" />
          </Button>
        </div>

        <ResumoNatural intencao={intencao} />

        <details className="mt-4 group">
          <summary className="cursor-pointer text-xs font-semibold text-primary uppercase tracking-wider list-none flex items-center gap-1">
            <span className="group-open:hidden">✏️ Corrigir algum dado</span>
            <span className="hidden group-open:inline">▾ Ocultar</span>
          </summary>
          <div className="mt-3">
            <CamposEditaveis intencao={intencao} onChange={onIntencaoChange} />
          </div>
        </details>

        {intencao.perguntar && intencao.perguntar.length > 0 && (
          <div className="mt-3 p-3 bg-gold/10 border-2 border-gold/40 rounded-lg text-sm">
            <strong>⚠️ Falta:</strong> {intencao.perguntar.join(", ")}
          </div>
        )}
      </div>

      {!online && (
        <div className="flex items-center gap-2 p-3 bg-muted border border-muted-foreground/20 rounded-lg text-xs">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Sem internet agora. Vamos guardar aqui no celular e mandar assim que voltar.
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={onCancelar} variant="outline" className="h-14 text-base font-semibold">
          🎤 Refazer
        </Button>
        <Button
          onClick={salvar}
          className="h-14 text-lg font-bold bg-primary hover:bg-primary/90"
        >
          <Check className="h-6 w-6 mr-1" /> Salvar
        </Button>
      </div>
    </div>
  );
}

// ============= Resumo natural (frases ao invés de labels técnicos) =============

function ResumoNatural({ intencao }: { intencao: Intencao }) {
  const linhas: { icone: string; texto: string }[] = [];

  if (intencao.tipo === "venda") {
    const v = intencao.venda ?? {};
    if (v.qtd_cabecas) linhas.push({ icone: "🐂", texto: `${v.qtd_cabecas} cabeças` });
    if (v.comprador) linhas.push({ icone: "👤", texto: `Para ${v.comprador}` });
    if (v.preco_arroba)
      linhas.push({ icone: "💰", texto: `R$ ${v.preco_arroba} a arroba` });
    if (v.peso_medio_arrobas)
      linhas.push({ icone: "⚖️", texto: `${v.peso_medio_arrobas}@ por animal` });
    if (v.data) linhas.push({ icone: "📅", texto: formatarData(v.data) });
  } else if (intencao.tipo === "pesagem") {
    const p = intencao.pesagem ?? {};
    if (p.brinco) linhas.push({ icone: "🏷️", texto: `Brinco ${p.brinco}` });
    if (p.peso_kg) linhas.push({ icone: "⚖️", texto: `${p.peso_kg} kg` });
    if (p.data) linhas.push({ icone: "📅", texto: formatarData(p.data) });
  } else if (intencao.tipo === "vacina") {
    const va = intencao.vacina ?? {};
    if (va.produto) linhas.push({ icone: "💉", texto: va.produto });
    if (va.brinco) linhas.push({ icone: "🏷️", texto: `Brinco ${va.brinco}` });
    if (va.lote_nome) linhas.push({ icone: "📦", texto: `Lote ${va.lote_nome}` });
    if (va.dose) linhas.push({ icone: "💧", texto: va.dose });
    if (va.data) linhas.push({ icone: "📅", texto: formatarData(va.data) });
  } else if (intencao.tipo === "cobertura") {
    const c = intencao.cobertura ?? {};
    if (c.brinco_matriz)
      linhas.push({ icone: "🐄", texto: `Matriz ${c.brinco_matriz}` });
    if (c.tipo)
      linhas.push({
        icone: "🐂",
        texto:
          c.tipo === "monta_natural"
            ? "Monta natural"
            : c.tipo === "inseminacao"
              ? "Inseminação"
              : "Transferência de embrião",
      });
    if (c.touro_identificacao)
      linhas.push({ icone: "🧬", texto: c.touro_identificacao });
    if (c.data) linhas.push({ icone: "📅", texto: formatarData(c.data) });
  }

  if (linhas.length === 0) {
    return (
      <p className="text-sm text-muted-foreground italic">
        Sem detalhes — toque em "Corrigir" para preencher.
      </p>
    );
  }

  return (
    <ul className="space-y-2">
      {linhas.map((l, i) => (
        <li key={i} className="flex items-center gap-3 text-lg">
          <span className="text-2xl shrink-0 w-8 text-center">{l.icone}</span>
          <span className="font-semibold">{l.texto}</span>
        </li>
      ))}
    </ul>
  );
}

function formatarData(iso: string): string {
  try {
    const [y, m, d] = iso.split("-");
    if (y && m && d) return `${d}/${m}/${y}`;
  } catch {
    /* noop */
  }
  return iso;
}

// ============= Campos editáveis (modo "corrigir") =============

function CamposEditaveis({
  intencao,
  onChange,
}: {
  intencao: Intencao;
  onChange: (i: Intencao) => void;
}) {
  function up<K extends keyof Intencao>(k: K, v: Intencao[K]) {
    onChange({ ...intencao, [k]: v });
  }

  if (intencao.tipo === "venda") {
    const v = intencao.venda ?? {};
    const setV = (patch: Partial<NonNullable<Intencao["venda"]>>) =>
      up("venda", { ...v, ...patch });
    return (
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Comprador" colSpan={2}>
          <Input
            value={v.comprador ?? ""}
            onChange={(e) => setV({ comprador: e.target.value })}
          />
        </Campo>
        <Campo label="Cabeças">
          <Input
            type="number"
            value={v.qtd_cabecas ?? ""}
            onChange={(e) => setV({ qtd_cabecas: Number(e.target.value) || undefined })}
          />
        </Campo>
        <Campo label="R$/arroba">
          <Input
            type="number"
            step="0.01"
            value={v.preco_arroba ?? ""}
            onChange={(e) => setV({ preco_arroba: Number(e.target.value) || undefined })}
          />
        </Campo>
        <Campo label="Peso médio (@)">
          <Input
            type="number"
            step="0.01"
            value={v.peso_medio_arrobas ?? ""}
            onChange={(e) =>
              setV({ peso_medio_arrobas: Number(e.target.value) || undefined })
            }
          />
        </Campo>
        <Campo label="Data">
          <Input
            type="date"
            value={v.data ?? new Date().toISOString().slice(0, 10)}
            onChange={(e) => setV({ data: e.target.value })}
          />
        </Campo>
      </div>
    );
  }

  if (intencao.tipo === "pesagem") {
    const p = intencao.pesagem ?? {};
    const setP = (patch: Partial<NonNullable<Intencao["pesagem"]>>) =>
      up("pesagem", { ...p, ...patch });
    return (
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Brinco">
          <Input value={p.brinco ?? ""} onChange={(e) => setP({ brinco: e.target.value })} />
        </Campo>
        <Campo label="Peso (kg)">
          <Input
            type="number"
            step="0.1"
            value={p.peso_kg ?? ""}
            onChange={(e) => setP({ peso_kg: Number(e.target.value) || undefined })}
          />
        </Campo>
        <Campo label="Data" colSpan={2}>
          <Input
            type="date"
            value={p.data ?? new Date().toISOString().slice(0, 10)}
            onChange={(e) => setP({ data: e.target.value })}
          />
        </Campo>
      </div>
    );
  }

  if (intencao.tipo === "vacina") {
    const va = intencao.vacina ?? {};
    const setVa = (patch: Partial<NonNullable<Intencao["vacina"]>>) =>
      up("vacina", { ...va, ...patch });
    return (
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Produto" colSpan={2}>
          <Input value={va.produto ?? ""} onChange={(e) => setVa({ produto: e.target.value })} />
        </Campo>
        <Campo label="Brinco (1 animal)">
          <Input value={va.brinco ?? ""} onChange={(e) => setVa({ brinco: e.target.value })} />
        </Campo>
        <Campo label="ou Lote">
          <Input
            value={va.lote_nome ?? ""}
            onChange={(e) => setVa({ lote_nome: e.target.value })}
          />
        </Campo>
        <Campo label="Dose">
          <Input value={va.dose ?? ""} onChange={(e) => setVa({ dose: e.target.value })} />
        </Campo>
        <Campo label="Data">
          <Input
            type="date"
            value={va.data ?? new Date().toISOString().slice(0, 10)}
            onChange={(e) => setVa({ data: e.target.value })}
          />
        </Campo>
      </div>
    );
  }

  if (intencao.tipo === "cobertura") {
    const c = intencao.cobertura ?? {};
    const setC = (patch: Partial<NonNullable<Intencao["cobertura"]>>) =>
      up("cobertura", { ...c, ...patch });
    return (
      <div className="grid grid-cols-2 gap-2">
        <Campo label="Brinco da matriz">
          <Input
            value={c.brinco_matriz ?? ""}
            onChange={(e) => setC({ brinco_matriz: e.target.value })}
          />
        </Campo>
        <Campo label="Tipo">
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={c.tipo ?? "monta_natural"}
            onChange={(e) =>
              setC({ tipo: e.target.value as NonNullable<Intencao["cobertura"]>["tipo"] })
            }
          >
            <option value="monta_natural">Monta natural</option>
            <option value="inseminacao">Inseminação</option>
            <option value="transferencia_embriao">Transferência embrião</option>
          </select>
        </Campo>
        <Campo label="Touro / sêmen" colSpan={2}>
          <Input
            value={c.touro_identificacao ?? ""}
            onChange={(e) => setC({ touro_identificacao: e.target.value })}
          />
        </Campo>
        <Campo label="Data" colSpan={2}>
          <Input
            type="date"
            value={c.data ?? new Date().toISOString().slice(0, 10)}
            onChange={(e) => setC({ data: e.target.value })}
          />
        </Campo>
      </div>
    );
  }
  return null;
}

function Campo({
  label,
  children,
  colSpan,
}: {
  label: string;
  children: React.ReactNode;
  colSpan?: 1 | 2;
}) {
  return (
    <div className={colSpan === 2 ? "col-span-2" : ""}>
      <Label className="text-[11px] text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

// ============= Persistência offline =============

/**
 * Mapeia a Intenção para a fila de mutações offline (src/lib/sync.ts).
 * Usa procedures que já existem no SUPABASE_HANDLERS — venda/pesagem/custo
 * etc. Para vacina/cobertura ainda não há handler; nesse caso guardamos
 * com procedure custom que será processada quando voltar online via tabela direta.
 */
async function enfileirarOffline(fazendaId: string, intencao: Intencao) {
  if (intencao.tipo === "venda") {
    const v = intencao.venda ?? {};
    const peso_total =
      v.peso_total_kg ?? (v.qtd_cabecas ?? 0) * (v.peso_medio_arrobas ?? 0) * 30;
    const valor_total = ((peso_total / 30) * (v.preco_arroba ?? 0)) || 0;
    await enqueueMutation(
      "vendas.criar",
      {
        fazenda_id: fazendaId,
        data: v.data ?? new Date().toISOString().slice(0, 10),
        comprador: v.comprador,
        qtd_cabecas: v.qtd_cabecas ?? 0,
        peso_total_kg: peso_total,
        preco_arroba: v.preco_arroba ?? 0,
        valor_total,
      },
      { fazendaId },
    );
    return;
  }

  if (intencao.tipo === "pesagem") {
    const p = intencao.pesagem ?? {};
    // Sem internet não dá pra resolver brinco→animal_id confiável, então
    // guardamos a intenção bruta para resolver no flush.
    await enqueueMutation(
      "voz.pesagem",
      {
        fazenda_id: fazendaId,
        brinco: p.brinco,
        peso_kg: p.peso_kg,
        data: p.data ?? new Date().toISOString().slice(0, 10),
      },
      { fazendaId },
    );
    return;
  }

  if (intencao.tipo === "vacina") {
    await enqueueMutation("voz.vacina", { fazenda_id: fazendaId, ...(intencao.vacina ?? {}) }, { fazendaId });
    return;
  }

  if (intencao.tipo === "cobertura") {
    await enqueueMutation(
      "voz.cobertura",
      { fazenda_id: fazendaId, ...(intencao.cobertura ?? {}) },
      { fazendaId },
    );
    return;
  }
}

// ============= Helpers =============

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = r.result as string;
      resolve(s.split(",")[1] ?? "");
    };
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

function mensagemErro(e: unknown): string {
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return "Erro inesperado.";
}
