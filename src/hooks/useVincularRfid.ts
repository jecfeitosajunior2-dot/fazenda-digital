import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Vincula um brinco RFID a um animal já cadastrado.
 *
 * Caso de uso: pequeno/médio pecuarista que cadastrou animais sem RFID
 * e agora começou a usar bastão. Ele acha o animal pelo nº interno
 * (`brinco`) e cola o RFID lido nele.
 */
export function useVincularRfid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ animalId, rfid }: { animalId: string; rfid: string }) => {
      const { error } = await supabase
        .from("animais")
        .update({ rfid_brinco: rfid })
        .eq("id", animalId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["animal-por-identificador"] });
    },
  });
}
