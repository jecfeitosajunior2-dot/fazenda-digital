import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";

export interface FazendaResumo {
  id: string;
  nome: string;
  municipio: string | null;
  uf: string | null;
  role: string;
}

/**
 * Lista todas as fazendas das quais o usuário logado é membro,
 * com o papel (role) que ele tem em cada uma.
 */
export function useMinhasFazendas() {
  const { usuario, isAuthenticated } = useAuth();

  return useQuery<FazendaResumo[]>({
    queryKey: ["minhas-fazendas", usuario?.id],
    enabled: !!usuario?.id && isAuthenticated,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fazenda_membros")
        .select("role, fazendas:fazenda_id ( id, nome, municipio, uf )")
        .eq("user_id", usuario!.id);

      if (error) throw error;

      return (data ?? [])
        .map((row: any) => {
          const f = row.fazendas;
          if (!f) return null;
          return {
            id: f.id,
            nome: f.nome,
            municipio: f.municipio ?? null,
            uf: f.uf ?? null,
            role: row.role,
          } as FazendaResumo;
        })
        .filter(Boolean) as FazendaResumo[];
    },
  });
}

/**
 * Troca a fazenda atual do usuário (atualiza profiles.fazenda_atual_id)
 * e invalida todos os caches de dados de fazenda.
 */
export function useTrocarFazenda() {
  const { usuario } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (fazendaId: string) => {
      if (!usuario?.id) throw new Error("Sem usuário autenticado");
      const { error } = await supabase
        .from("profiles")
        .update({ fazenda_atual_id: fazendaId })
        .eq("id", usuario.id);
      if (error) throw error;
      return fazendaId;
    },
    onSuccess: () => {
      // Invalida tudo — qualquer query dependente da fazenda atual precisa refazer.
      qc.invalidateQueries();
    },
  });
}
