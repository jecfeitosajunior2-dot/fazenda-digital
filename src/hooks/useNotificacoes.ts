import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "./useFazendaAtual";
import { useAuth } from "@/lib/auth-context";

export interface Notificacao {
  id: string;
  fazenda_id: string;
  aviso_key: string;
  categoria: string;
  severidade: "alta" | "media" | "info";
  titulo: string;
  descricao: string | null;
  link: string | null;
  qtd: number | null;
  lida_por: string[];
  dia: string;
  created_at: string;
}

export function useNotificacoes() {
  const { data: fazenda } = useFazendaAtual();
  const fazendaId = fazenda?.id ?? null;
  const qc = useQueryClient();

  const query = useQuery<Notificacao[]>({
    queryKey: ["notificacoes", fazendaId],
    enabled: !!fazendaId,
    staleTime: 15_000,
    queryFn: async () => {
      if (!fazendaId) return [];
      const { data, error } = await supabase
        .from("notificacoes")
        .select("*")
        .eq("fazenda_id", fazendaId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as Notificacao[];
    },
  });

  // Realtime: invalida cache quando chegam novas notificações
  useEffect(() => {
    if (!fazendaId) return;
    const channel = supabase
      .channel(`notificacoes-${fazendaId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notificacoes", filter: `fazenda_id=eq.${fazendaId}` },
        () => {
          qc.invalidateQueries({ queryKey: ["notificacoes", fazendaId] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [fazendaId, qc]);

  return query;
}

export function useMarcarLida() {
  const { usuario } = useAuth();
  const user = usuario;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (notif: Notificacao) => {
      if (!user) return;
      if (notif.lida_por.includes(user.id)) return;
      const novas = [...notif.lida_por, user.id];
      const { error } = await supabase
        .from("notificacoes")
        .update({ lida_por: novas })
        .eq("id", notif.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notificacoes"] }),
  });
}

export function useMarcarTodasLidas() {
  const { usuario } = useAuth();
  const user = usuario;
  const { data: fazenda } = useFazendaAtual();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!user || !fazenda) return;
      const { data: notifs } = await supabase
        .from("notificacoes")
        .select("id, lida_por")
        .eq("fazenda_id", fazenda.id);
      if (!notifs) return;
      const updates = notifs
        .filter((n: any) => !(n.lida_por ?? []).includes(user.id))
        .map((n: any) =>
          supabase
            .from("notificacoes")
            .update({ lida_por: [...(n.lida_por ?? []), user.id] })
            .eq("id", n.id),
        );
      await Promise.all(updates);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notificacoes"] }),
  });
}

export function useExcluirNotificacao() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notificacoes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notificacoes"] }),
  });
}
