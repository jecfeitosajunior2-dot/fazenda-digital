import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { useAuth } from "@/lib/auth-context";
import { db, enqueueMutation, countPending } from "@/lib/offline-db";
import type { AcaoPayload } from "@/components/rfid/AcaoForm";

/**
 * Hook que consolida as ações da tela de leitura RFID:
 *  - registrar uma leitura (apenas log)
 *  - registrar peso/vacina/ocorrência ligados ao animal
 *  - enfileirar offline e tocar o sync
 *
 * Toda mutação é gravada na tabela `rfid_leituras`. Quando for "peso",
 * também cria o registro real em `pesagens` para alimentar GMD.
 */

interface RegistrarLeituraInput {
  rfid: string;
  animal_id: string | null;
  acao?: AcaoPayload;
  gps?: { lat: number; long: number } | null;
}

export function usePendentesRfid() {
  const [pendentes, setPendentes] = useState(0);
  useEffect(() => {
    let alive = true;
    async function tick() {
      const n = await countPending();
      if (alive) setPendentes(n);
    }
    tick();
    const id = setInterval(tick, 4000);
    window.addEventListener("online", tick);
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener("online", tick);
    };
  }, []);
  return pendentes;
}

export function useLeiturasHoje() {
  const { data: fazenda } = useFazendaAtual();
  return useQuery({
    queryKey: ["rfid-leituras-hoje", fazenda?.id],
    enabled: !!fazenda?.id,
    queryFn: async () => {
      const inicio = new Date();
      inicio.setHours(0, 0, 0, 0);
      const { data, error } = await supabase
        .from("rfid_leituras")
        .select("id, rfid_brinco, animal_id, tipo_acao, dados_json, created_at")
        .eq("fazenda_id", fazenda!.id)
        .gte("created_at", inicio.toISOString())
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useRegistrarLeitura() {
  const { data: fazenda } = useFazendaAtual();
  const { usuario } = useAuth();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (input: RegistrarLeituraInput) => {
      if (!fazenda?.id) throw new Error("Sem fazenda atual");
      const tipo_acao = input.acao?.tipo ?? "leitura";
      const payload = {
        fazenda_id: fazenda.id,
        animal_id: input.animal_id ?? undefined,
        rfid_brinco: input.rfid,
        tipo_acao,
        dados_json: JSON.parse(JSON.stringify(input.acao ?? {})),
        gps_lat: input.gps?.lat ?? undefined,
        gps_long: input.gps?.long ?? undefined,
        created_by: usuario?.id ?? undefined,
      };

      // Tenta online; se falhar, vai pra fila offline.
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueMutation("rfid_leituras.insert", payload, { fazendaId: fazenda.id });
        if (input.acao?.tipo === "peso" && input.animal_id && input.acao.peso) {
          await enqueueMutation(
            "pesagens.criar",
            {
              fazenda_id: fazenda.id,
              animal_id: input.animal_id,
              peso: input.acao.peso,
              data: new Date().toISOString().slice(0, 10),
            },
            { fazendaId: fazenda.id },
          );
        }
        return { offline: true };
      }

      const { error } = await supabase.from("rfid_leituras").insert([payload]);
      if (error) {
        // Backup offline em caso de erro de rede
        await enqueueMutation("rfid_leituras.insert", payload, { fazendaId: fazenda.id });
        throw error;
      }

      // Se foi peso, também cria pesagem real
      if (input.acao?.tipo === "peso" && input.animal_id && input.acao.peso) {
        await supabase.from("pesagens").insert({
          fazenda_id: fazenda.id,
          animal_id: input.animal_id,
          peso: input.acao.peso,
          data: new Date().toISOString().slice(0, 10),
        });
      }
      return { offline: false };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rfid-leituras-hoje"] });
    },
  });
}

/** Captura GPS sem travar a UI — devolve null se usuário negar ou demorar. */
export function obterGps(): Promise<{ lat: number; long: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    const timer = setTimeout(() => resolve(null), 3000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        resolve({ lat: pos.coords.latitude, long: pos.coords.longitude });
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: false, timeout: 2500, maximumAge: 60_000 },
    );
  });
}
