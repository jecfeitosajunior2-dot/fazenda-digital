import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "./useFazendaAtual";
import type { DashboardData, ComposicaoFatia } from "@/types/app-router";

const COMPOSICAO_CORES = [
  "hsl(152 56% 15%)",
  "hsl(151 39% 41%)",
  "hsl(30 50% 65%)",
  "hsl(44 70% 47%)",
  "hsl(200 60% 50%)",
];

const EMPTY: DashboardData = {
  totalAnimais: 0,
  totalArrobas: 0,
  faturamentoTotal: 0,
  custosTotal: 0,
  lucroTotal: 0,
  mediaPeso: 0,
  vendas: 0,
  composicao: [],
};

/**
 * Agrega métricas do Dashboard direto do Supabase (animais, vendas, custos).
 * Tudo escopo da fazenda atual; RLS garante isolamento.
 */
export function useDashboard() {
  const { data: fazenda, isLoading: carregandoFazenda } = useFazendaAtual();
  const fazendaId = fazenda?.id ?? null;

  return useQuery<DashboardData>({
    queryKey: ["dashboard", fazendaId],
    enabled: !!fazendaId && !carregandoFazenda,
    staleTime: 30_000,
    queryFn: async () => {
      if (!fazendaId) return EMPTY;

      const [animaisRes, vendasRes, custosRes] = await Promise.all([
        supabase
          .from("animais")
          .select("id, categoria, peso_atual, status")
          .eq("fazenda_id", fazendaId)
          .eq("status", "ativo"),
        supabase
          .from("vendas")
          .select("id, valor_total, qtd_cabecas, peso_total_kg")
          .eq("fazenda_id", fazendaId),
        supabase
          .from("custos")
          .select("id, valor")
          .eq("fazenda_id", fazendaId),
      ]);

      const animais = animaisRes.data ?? [];
      const vendas = vendasRes.data ?? [];
      const custos = custosRes.data ?? [];

      const totalAnimais = animais.length;
      const pesoTotal = animais.reduce((s, a) => s + Number(a.peso_atual ?? 0), 0);
      const mediaPeso = totalAnimais > 0 ? Math.round(pesoTotal / totalAnimais) : 0;
      const totalArrobas = Math.round(pesoTotal / 30);

      const faturamentoTotal = vendas.reduce((s, v) => s + Number(v.valor_total ?? 0), 0);
      const custosTotal = custos.reduce((s, c) => s + Number(c.valor ?? 0), 0);
      const lucroTotal = faturamentoTotal - custosTotal;

      // Composição por categoria
      const buckets = new Map<string, number>();
      for (const a of animais) {
        const cat = (a.categoria || "Outros").trim() || "Outros";
        buckets.set(cat, (buckets.get(cat) ?? 0) + 1);
      }
      const composicao: ComposicaoFatia[] = Array.from(buckets.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([label, value], i) => ({
          label,
          value,
          color: COMPOSICAO_CORES[i % COMPOSICAO_CORES.length],
        }));

      return {
        totalAnimais,
        totalArrobas,
        faturamentoTotal,
        custosTotal,
        lucroTotal,
        mediaPeso,
        vendas: vendas.length,
        composicao,
      };
    },
  });
}
