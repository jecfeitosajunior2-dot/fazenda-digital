import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAvisos, type Aviso } from "./useAvisos";
import { useFazendaAtual } from "./useFazendaAtual";

const PUSH_KEY = "notif:push:enabled";

export function isPushHabilitado() {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  return Notification.permission === "granted" && localStorage.getItem(PUSH_KEY) === "1";
}

export async function pedirPermissaoPush(): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission === "granted") {
    localStorage.setItem(PUSH_KEY, "1");
    return true;
  }
  if (Notification.permission === "denied") return false;
  const r = await Notification.requestPermission();
  if (r === "granted") {
    localStorage.setItem(PUSH_KEY, "1");
    return true;
  }
  return false;
}

export function desabilitarPush() {
  localStorage.removeItem(PUSH_KEY);
}

function dispararPush(titulo: string, body: string) {
  try {
    if (!isPushHabilitado()) return;
    if (document.visibilityState === "visible") return; // evita pop em foreground (Sonner já mostra)
    new Notification(titulo, { body, icon: "/fazenda-logo.png", badge: "/fazenda-logo.png" });
  } catch {
    /* noop */
  }
}

/**
 * Sincroniza os avisos calculados em useAvisos com a tabela `notificacoes`.
 * - Insere uma linha por aviso de severidade alta/média (uma por dia).
 * - Dispara push do navegador para novidades do dia.
 * Roda em background sempre que o app estiver montado.
 */
export function useSincronizarNotificacoes() {
  const { data: avisos } = useAvisos();
  const { data: fazenda } = useFazendaAtual();
  const jaProcessadosRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!fazenda?.id || !avisos) return;
    const hoje = new Date().toISOString().slice(0, 10);

    (async () => {
      // Filtra apenas alta/média
      const relevantes = avisos.filter(
        (a) => a.severidade === "alta" || a.severidade === "media",
      );
      if (relevantes.length === 0) return;

      // Verifica quais já existem hoje na tabela
      const { data: existentes } = await supabase
        .from("notificacoes")
        .select("aviso_key")
        .eq("fazenda_id", fazenda.id)
        .eq("dia", hoje);

      const jaExistem = new Set((existentes ?? []).map((n: any) => n.aviso_key));

      const novos: Aviso[] = relevantes.filter((a) => !jaExistem.has(a.id));
      if (novos.length === 0) return;

      const inserts = novos.map((a) => ({
        fazenda_id: fazenda.id,
        aviso_key: a.id,
        categoria: a.categoria,
        severidade: a.severidade,
        titulo: a.titulo,
        descricao: a.descricao,
        link: a.acaoTo ?? null,
        qtd: a.qtd ?? 0,
        dia: hoje,
      }));

      const { error } = await supabase
        .from("notificacoes")
        .upsert(inserts, { onConflict: "fazenda_id,aviso_key,dia", ignoreDuplicates: true });

      if (!error) {
        for (const a of novos) {
          const k = `${fazenda.id}:${a.id}:${hoje}`;
          if (jaProcessadosRef.current.has(k)) continue;
          jaProcessadosRef.current.add(k);
          dispararPush(a.titulo, a.descricao);
        }
      }
    })();
  }, [avisos, fazenda?.id]);
}
