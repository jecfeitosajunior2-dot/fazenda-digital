import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/trpc";
import { qk } from "@/lib/query-keys";
import type { EstadoBR, CotacaoArroba } from "@/types/app-router";

/**
 * Hook que busca a cotação atual da arroba (CEPEA/ESALQ) por estado.
 * O backend é responsável por consultar a fonte oficial.
 * Retorna `data` indefinido enquanto carrega ou em caso de erro silencioso.
 */
export function useCotacaoArroba(uf?: EstadoBR) {
  return useQuery<CotacaoArroba>({
    queryKey: qk.cotacao.arroba(uf ?? "SP"),
    queryFn: () => api.cotacao.arroba({ uf: uf ?? "SP" }),
    enabled: !!uf,
    staleTime: 1000 * 60 * 30, // 30 min
    retry: 0, // se o backend não tiver o procedure, falha silencioso
  });
}
