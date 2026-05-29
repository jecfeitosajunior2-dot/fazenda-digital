import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isRouteFeatureEnabled } from "@/config/features";
import { useFazendaAtual } from "./useFazendaAtual";

export type AvisoSeveridade = "alta" | "media" | "info";
export type AvisoCategoria =
  | "ganho_peso"
  | "abate"
  | "reproducao"
  | "sanitario"
  | "pesagem"
  | "rebanho";

export interface Aviso {
  id: string;
  categoria: AvisoCategoria;
  severidade: AvisoSeveridade;
  titulo: string;
  descricao: string;
  acaoLabel?: string;
  acaoTo?: string;
  animaisIds?: string[];
  qtd?: number;
}

const HOJE = () => new Date();
const diasEntre = (a: Date | string, b: Date | string = HOJE()) => {
  const da = typeof a === "string" ? new Date(a) : a;
  const db = typeof b === "string" ? new Date(b) : b;
  return Math.floor((db.getTime() - da.getTime()) / 86_400_000);
};

export function useAvisos() {
  const { data: fazenda } = useFazendaAtual();
  const fazendaId = fazenda?.id ?? null;

  return useQuery<Aviso[]>({
    queryKey: ["avisos", fazendaId],
    enabled: !!fazendaId,
    staleTime: 60_000,
    queryFn: async () => {
      if (!fazendaId) return [];

      const [animaisRes, pesagensRes, vacinasRes, coberturasRes] = await Promise.all([
        supabase
          .from("animais")
          .select("id, brinco, sexo, categoria, peso_atual, data_nascimento, status, created_at")
          .eq("fazenda_id", fazendaId)
          .eq("status", "ativo"),
        supabase
          .from("pesagens")
          .select("id, animal_id, data, peso")
          .eq("fazenda_id", fazendaId)
          .order("data", { ascending: true }),
        supabase
          .from("vacinas")
          .select("id, animal_id, produto, data, carencia_dias")
          .eq("fazenda_id", fazendaId),
        supabase
          .from("coberturas")
          .select("id, matriz_id, data, status, data_prevista_parto")
          .eq("fazenda_id", fazendaId),
      ]);

      const animais = animaisRes.data ?? [];
      const pesagens = pesagensRes.data ?? [];
      const vacinas = vacinasRes.data ?? [];
      const coberturas = coberturasRes.data ?? [];

      const avisos: Aviso[] = [];

      // Indexar pesagens por animal
      const pesPorAnimal = new Map<string, typeof pesagens>();
      for (const p of pesagens) {
        const arr = pesPorAnimal.get(p.animal_id) ?? [];
        arr.push(p);
        pesPorAnimal.set(p.animal_id, arr);
      }

      // 1) Animais sem pesagem há mais de 90 dias
      const semPesagem: string[] = [];
      const semPesagemBrincos: string[] = [];
      for (const a of animais) {
        const arr = pesPorAnimal.get(a.id) ?? [];
        const ultima = arr[arr.length - 1];
        const ref = ultima ? new Date(ultima.data) : new Date(a.created_at);
        if (diasEntre(ref) > 90) {
          semPesagem.push(a.id);
          semPesagemBrincos.push(a.brinco);
        }
      }
      if (semPesagem.length > 0) {
        avisos.push({
          id: "sem-pesagem-90d",
          categoria: "pesagem",
          severidade: semPesagem.length >= 10 ? "alta" : "media",
          titulo: `${semPesagem.length} ${semPesagem.length === 1 ? "animal" : "animais"} sem pesagem há +90 dias`,
          descricao:
            semPesagemBrincos.slice(0, 6).map((b) => `#${b}`).join(", ") +
            (semPesagemBrincos.length > 6 ? ` e +${semPesagemBrincos.length - 6}` : ""),
          acaoLabel: "Ir para Rebanho",
          acaoTo: "/rebanho",
          animaisIds: semPesagem,
          qtd: semPesagem.length,
        });
      }

      // 2) GMD travado (média < 0.3 kg/dia nas últimas 2 pesagens, com no mínimo 21 dias entre elas)
      const gmdTravado: { brinco: string; gmd: number; id: string }[] = [];
      for (const a of animais) {
        const arr = pesPorAnimal.get(a.id) ?? [];
        if (arr.length < 2) continue;
        const last = arr[arr.length - 1];
        const prev = arr[arr.length - 2];
        const dias = diasEntre(prev.data, new Date(last.data));
        if (dias < 21) continue;
        const gmd = (Number(last.peso) - Number(prev.peso)) / dias;
        if (gmd < 0.3) gmdTravado.push({ brinco: a.brinco, gmd, id: a.id });
      }
      if (gmdTravado.length > 0) {
        const top = gmdTravado.sort((a, b) => a.gmd - b.gmd).slice(0, 5);
        avisos.push({
          id: "gmd-travado",
          categoria: "ganho_peso",
          severidade: "alta",
          titulo: `${gmdTravado.length} ${gmdTravado.length === 1 ? "animal travado" : "animais travados"} no ganho de peso`,
          descricao:
            "Mais lentos: " +
            top.map((t) => `#${t.brinco} (${t.gmd.toFixed(2).replace(".", ",")} kg/dia)`).join(", "),
          acaoLabel: "Ver no Rebanho",
          acaoTo: "/rebanho",
          animaisIds: gmdTravado.map((g) => g.id),
          qtd: gmdTravado.length,
        });
      }

      // 3) Ponto de abate — machos com peso >= 540 kg (18@)
      const abate = animais.filter(
        (a) => a.sexo === "macho" && Number(a.peso_atual ?? 0) >= 540,
      );
      if (abate.length > 0) {
        avisos.push({
          id: "ponto-abate",
          categoria: "abate",
          severidade: "info",
          titulo: `${abate.length} ${abate.length === 1 ? "animal" : "animais"} no ponto de abate (18@+)`,
          descricao:
            "Brincos: " +
            abate.slice(0, 8).map((a) => `#${a.brinco}`).join(", ") +
            (abate.length > 8 ? ` e +${abate.length - 8}` : "") +
            ". Considere venda.",
          acaoLabel: "Registrar venda",
          acaoTo: "/vendas",
          animaisIds: abate.map((a) => a.id),
          qtd: abate.length,
        });
      }

      // 4) Vacina vencendo (carência terminando nos próximos 15 dias)
      const vacinaVencendo: string[] = [];
      for (const v of vacinas) {
        const fim = new Date(v.data);
        fim.setDate(fim.getDate() + (v.carencia_dias ?? 0));
        const restam = diasEntre(HOJE(), fim);
        if (restam >= 0 && restam <= 15) vacinaVencendo.push(v.animal_id);
      }
      const vacinaUnique = Array.from(new Set(vacinaVencendo));
      if (vacinaUnique.length > 0) {
        avisos.push({
          id: "vacina-vencendo",
          categoria: "sanitario",
          severidade: "media",
          titulo: `${vacinaUnique.length} ${vacinaUnique.length === 1 ? "animal" : "animais"} com carência vencendo em 15 dias`,
          descricao: "Reforço/nova dose pode ser necessária. Confira o controle sanitário.",
          acaoLabel: "Sanitário",
          acaoTo: isRouteFeatureEnabled("/sanitario") ? "/sanitario" : "/rebanho",
          animaisIds: vacinaUnique,
          qtd: vacinaUnique.length,
        });
      }

      // 5) Matrizes sem cobertura há mais de 365 dias
      const matrizes = animais.filter(
        (a) => a.sexo === "femea" && /matriz|vaca/i.test(a.categoria ?? ""),
      );
      const ultimaCobPorMatriz = new Map<string, string>();
      for (const c of coberturas) {
        const atual = ultimaCobPorMatriz.get(c.matriz_id);
        if (!atual || c.data > atual) ultimaCobPorMatriz.set(c.matriz_id, c.data);
      }
      const matrizesAtrasadas: string[] = [];
      const matrizesAtrasadasBrincos: string[] = [];
      for (const m of matrizes) {
        const ult = ultimaCobPorMatriz.get(m.id);
        const ref = ult ? new Date(ult) : new Date(m.created_at);
        if (diasEntre(ref) > 365) {
          matrizesAtrasadas.push(m.id);
          matrizesAtrasadasBrincos.push(m.brinco);
        }
      }
      if (matrizesAtrasadas.length > 0) {
        avisos.push({
          id: "matriz-atrasada",
          categoria: "reproducao",
          severidade: "media",
          titulo: `${matrizesAtrasadas.length} ${matrizesAtrasadas.length === 1 ? "matriz atrasada" : "matrizes atrasadas"} (sem cobertura há +1 ano)`,
          descricao:
            matrizesAtrasadasBrincos.slice(0, 6).map((b) => `#${b}`).join(", ") +
            (matrizesAtrasadasBrincos.length > 6
              ? ` e +${matrizesAtrasadasBrincos.length - 6}`
              : ""),
          acaoLabel: "Reprodução",
          acaoTo: isRouteFeatureEnabled("/reproducao")
            ? "/reproducao"
            : "/manejo-reprodutivo",
          animaisIds: matrizesAtrasadas,
          qtd: matrizesAtrasadas.length,
        });
      }

      // 6) Partos previstos próximos 30 dias
      const partoEm30 = coberturas.filter((c) => {
        if (c.status !== "prenhe" || !c.data_prevista_parto) return false;
        const d = diasEntre(HOJE(), new Date(c.data_prevista_parto));
        return d >= 0 && d <= 30;
      });
      if (partoEm30.length > 0) {
        avisos.push({
          id: "parto-previsto",
          categoria: "reproducao",
          severidade: "info",
          titulo: `${partoEm30.length} ${partoEm30.length === 1 ? "parto previsto" : "partos previstos"} em 30 dias`,
          descricao: "Prepare o piquete-maternidade e o reforço sanitário.",
          acaoLabel: "Reprodução",
          acaoTo: isRouteFeatureEnabled("/reproducao")
            ? "/reproducao"
            : "/manejo-reprodutivo",
          qtd: partoEm30.length,
        });
      }

      // 7) Pesagens duplicadas no mesmo dia
      const dupPorAnimal = new Map<string, number>();
      for (const [animalId, arr] of pesPorAnimal) {
        const cont = new Map<string, number>();
        for (const p of arr) cont.set(p.data, (cont.get(p.data) ?? 0) + 1);
        const dups = Array.from(cont.values()).filter((n) => n > 1).length;
        if (dups > 0) dupPorAnimal.set(animalId, dups);
      }
      if (dupPorAnimal.size > 0) {
        const brincos = animais
          .filter((a) => dupPorAnimal.has(a.id))
          .map((a) => a.brinco);
        avisos.push({
          id: "pesagens-duplicadas",
          categoria: "pesagem",
          severidade: "info",
          titulo: `${dupPorAnimal.size} ${dupPorAnimal.size === 1 ? "animal" : "animais"} com pesagens duplicadas`,
          descricao:
            "Brincos: " +
            brincos.slice(0, 8).map((b) => `#${b}`).join(", ") +
            (brincos.length > 8 ? ` e +${brincos.length - 8}` : "") +
            ". Revise o histórico para evitar erro de ganho.",
          acaoLabel: "Ver Rebanho",
          acaoTo: "/rebanho",
          animaisIds: Array.from(dupPorAnimal.keys()),
          qtd: dupPorAnimal.size,
        });
      }

      // Ordena por severidade
      const ordem: Record<AvisoSeveridade, number> = { alta: 0, media: 1, info: 2 };
      avisos.sort((a, b) => ordem[a.severidade] - ordem[b.severidade]);

      return avisos;
    },
  });
}
