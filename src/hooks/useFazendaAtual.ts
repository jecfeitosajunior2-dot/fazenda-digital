import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";

/**
 * Retorna a fazenda atual selecionada pelo usuário.
 * Resolve via profiles.fazenda_atual_id ou primeira fazenda da qual é membro.
 */
export function useFazendaAtual() {
  const { usuario, isAuthenticated } = useAuth();

  return useQuery({
    queryKey: ["fazenda-atual", usuario?.id],
    enabled: !!usuario?.id && isAuthenticated,
    staleTime: 60_000,
    queryFn: async () => {
      const userId = usuario!.id;

      const { data: perfil } = await supabase
        .from("profiles")
        .select("fazenda_atual_id")
        .eq("id", userId)
        .maybeSingle();

      let fazendaId = perfil?.fazenda_atual_id ?? null;

      if (!fazendaId) {
        const { data: membro } = await supabase
          .from("fazenda_membros")
          .select("fazenda_id")
          .eq("user_id", userId)
          .limit(1)
          .maybeSingle();
        fazendaId = membro?.fazenda_id ?? null;
      }

      if (!fazendaId) return null;

      const { data: fazenda } = await supabase
        .from("fazendas")
        .select("id, nome, municipio, uf, area_ha")
        .eq("id", fazendaId)
        .maybeSingle();

      return fazenda;
    },
  });
}
