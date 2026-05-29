import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";

/**
 * Modos de busca de animal:
 *  - "rfid": busca pelo brinco eletrônico (`animais.rfid_brinco`) — usado
 *    pelo bastão Bluetooth e pelo input "Digitar nº do brinco RFID".
 *  - "brinco": busca pelo número visual do animal (`animais.brinco`) —
 *    usado pelo input "Digitar nº interno do animal" (ainda não temos
 *    coluna `numero_interno` separada; o brinco visual é o identificador
 *    interno padrão do projeto).
 *
 * Mesma função, só muda a coluna. Devolve `null` se não encontrar — caller
 * decide se mostra "cadastrar".
 */
export type ModoBuscaAnimal = "rfid" | "brinco";

const COLUNA_POR_MODO: Record<ModoBuscaAnimal, "rfid_brinco" | "brinco"> = {
  rfid: "rfid_brinco",
  brinco: "brinco",
};

export function useAnimalByRfid(
  identificador: string | null | undefined,
  modo: ModoBuscaAnimal = "rfid",
) {
  const { data: fazenda } = useFazendaAtual();

  return useQuery({
    queryKey: ["animal-por-identificador", fazenda?.id, modo, identificador],
    enabled: !!fazenda?.id && !!identificador,
    staleTime: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("animais")
        .select("id, brinco, rfid_brinco, sexo, categoria, raca, peso_atual, status, data_nascimento")
        .eq("fazenda_id", fazenda!.id)
        .eq(COLUNA_POR_MODO[modo], identificador!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}
