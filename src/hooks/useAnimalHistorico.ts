import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "./useFazendaAtual";
import { aplicacaoIncluiAnimal } from "@/lib/animal-sanitario";

export type VacinaRow = {
  id: string;
  animal_id: string;
  produto: string;
  data: string;
  dose: string | null;
  carencia_dias: number;
  lote_produto: string | null;
  observacao: string | null;
};

export type CoberturaRow = {
  id: string;
  matriz_id: string;
  data: string;
  tipo: string;
  status: string;
  data_diagnostico: string | null;
  data_prevista_parto: string | null;
  touro_identificacao: string | null;
  observacao: string | null;
};

export type AplicacaoSanitariaRow = {
  id: string;
  produto_id: string | null;
  produto_nome: string;
  categoria: string | null;
  data: string;
  dose_por_animal: number;
  unidade: "ml" | "dose";
  qtd_animais: number;
  total_consumido: number;
  custo_total: number;
  custo_por_animal: number;
  carencia_dias: number;
  proxima_aplicacao: string | null;
  status: string;
  brincos_resumo: string | null;
  animais_ids: string[];
  observacao: string | null;
};

export function useAnimalHistorico(animalId: string | null, brinco?: string | null) {
  const { data: fazenda } = useFazendaAtual();
  const fazendaId = fazenda?.id ?? null;

  return useQuery({
    queryKey: ["animal-historico", fazendaId, animalId, brinco],
    enabled: !!fazendaId && !!animalId,
    staleTime: 30_000,
    queryFn: async (): Promise<{
      vacinas: VacinaRow[];
      coberturas: CoberturaRow[];
      aplicacoes: AplicacaoSanitariaRow[];
    }> => {
      if (!fazendaId || !animalId) {
        return { vacinas: [], coberturas: [], aplicacoes: [] };
      }

      const [vacinasRes, coberturasRes, aplicacoesRes] = await Promise.all([
        supabase
          .from("vacinas")
          .select("id, animal_id, produto, data, dose, carencia_dias, lote_produto, observacao")
          .eq("fazenda_id", fazendaId)
          .eq("animal_id", animalId)
          .order("data", { ascending: false }),
        supabase
          .from("coberturas")
          .select("id, matriz_id, data, tipo, status, data_diagnostico, data_prevista_parto, touro_identificacao, observacao")
          .eq("fazenda_id", fazendaId)
          .eq("matriz_id", animalId)
          .order("data", { ascending: false }),
        supabase
          .from("aplicacoes_sanitarias" as never)
          .select(
            "id, produto_id, produto_nome, categoria, data, dose_por_animal, unidade, qtd_animais, total_consumido, custo_total, custo_por_animal, carencia_dias, proxima_aplicacao, status, brincos_resumo, animais_ids, observacao",
          )
          .eq("fazenda_id", fazendaId)
          .order("data", { ascending: false })
          .limit(500),
      ]);

      const brincoNorm = brinco ?? "";
      const aplicacoes = ((aplicacoesRes.data ?? []) as AplicacaoSanitariaRow[]).filter((a) =>
        aplicacaoIncluiAnimal(a, animalId, brincoNorm),
      );

      return {
        vacinas: (vacinasRes.data ?? []) as VacinaRow[],
        coberturas: (coberturasRes.data ?? []) as CoberturaRow[],
        aplicacoes,
      };
    },
  });
}
