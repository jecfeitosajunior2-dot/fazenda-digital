import { supabase } from "@/integrations/supabase/client";

/**
 * Persistência dos lançamentos vindos do "Caderno por Voz".
 *
 * Vive isolado para poder ser chamado tanto pelo dialog (online) quanto
 * pelo worker de sync offline (src/lib/sync.ts) sem importar componentes.
 */

export type IntencaoVoz = {
  tipo: "venda" | "pesagem" | "vacina" | "cobertura" | "desconhecido";
  confianca?: "alta" | "media" | "baixa";
  resumo_humano?: string;
  perguntar?: string[];
  venda?: Partial<{
    qtd_cabecas: number;
    comprador: string;
    preco_arroba: number;
    peso_medio_arrobas: number;
    peso_total_kg: number;
    data: string;
  }>;
  pesagem?: Partial<{ brinco: string; peso_kg: number; data: string }>;
  vacina?: Partial<{
    produto: string;
    brinco: string;
    lote_nome: string;
    dose: string;
    data: string;
  }>;
  cobertura?: Partial<{
    brinco_matriz: string;
    tipo: "monta_natural" | "inseminacao" | "transferencia_embriao";
    touro_identificacao: string;
    data: string;
  }>;
};

export type ResultadoSalvar = {
  ok: boolean;
  motivo?: "validacao" | "nao_encontrado" | "rede" | "desconhecido";
  mensagem?: string;
};

export async function salvarLancamentoVoz(
  fazendaId: string,
  intencao: IntencaoVoz,
): Promise<ResultadoSalvar> {
  try {
    if (intencao.tipo === "venda") {
      const v = intencao.venda ?? {};
      if (!v.comprador) return { ok: false, motivo: "validacao", mensagem: "Informe o comprador." };
      const peso_total =
        v.peso_total_kg ?? (v.qtd_cabecas ?? 0) * (v.peso_medio_arrobas ?? 0) * 30;
      const valor_total = ((peso_total / 30) * (v.preco_arroba ?? 0)) || 0;
      const { error } = await supabase.from("vendas").insert({
        fazenda_id: fazendaId,
        data: v.data ?? new Date().toISOString().slice(0, 10),
        comprador: v.comprador,
        qtd_cabecas: v.qtd_cabecas ?? 0,
        peso_total_kg: peso_total,
        preco_arroba: v.preco_arroba ?? 0,
        valor_total,
      });
      if (error) throw error;
      return { ok: true };
    }

    if (intencao.tipo === "pesagem") {
      const p = intencao.pesagem ?? {};
      if (!p.brinco || !p.peso_kg)
        return { ok: false, motivo: "validacao", mensagem: "Informe brinco e peso." };
      const animal = await acharAnimalPorBrinco(fazendaId, p.brinco);
      if (!animal)
        return {
          ok: false,
          motivo: "nao_encontrado",
          mensagem: `Animal com brinco "${p.brinco}" não encontrado.`,
        };
      const data = p.data ?? new Date().toISOString().slice(0, 10);
      const { error } = await supabase.from("pesagens").insert({
        fazenda_id: fazendaId,
        animal_id: animal.id,
        peso: p.peso_kg,
        data,
      });
      if (error) throw error;
      await supabase.from("animais").update({ peso_atual: p.peso_kg }).eq("id", animal.id);
      return { ok: true };
    }

    if (intencao.tipo === "vacina") {
      const va = intencao.vacina ?? {};
      if (!va.produto)
        return { ok: false, motivo: "validacao", mensagem: "Informe o produto." };
      let animais: { id: string }[] = [];
      if (va.brinco) {
        const a = await acharAnimalPorBrinco(fazendaId, va.brinco);
        if (a) animais = [a];
      } else if (va.lote_nome) {
        const { data: lote } = await supabase
          .from("lotes")
          .select("id")
          .eq("fazenda_id", fazendaId)
          .ilike("nome", `%${va.lote_nome}%`)
          .maybeSingle();
        if (lote) {
          const { data: rows } = await supabase
            .from("animais")
            .select("id")
            .eq("fazenda_id", fazendaId)
            .eq("lote_id", lote.id);
          animais = rows ?? [];
        }
      }
      if (animais.length === 0)
        return { ok: false, motivo: "nao_encontrado", mensagem: "Animal/lote não encontrado." };
      const data = va.data ?? new Date().toISOString().slice(0, 10);
      const inserts = animais.map((a) => ({
        fazenda_id: fazendaId,
        animal_id: a.id,
        produto: va.produto!,
        dose: va.dose ?? null,
        data,
        carencia_dias: 0,
      }));
      const { error } = await supabase.from("vacinas").insert(inserts);
      if (error) throw error;
      return { ok: true };
    }

    if (intencao.tipo === "cobertura") {
      const c = intencao.cobertura ?? {};
      if (!c.brinco_matriz)
        return { ok: false, motivo: "validacao", mensagem: "Informe o brinco da matriz." };
      const matriz = await acharAnimalPorBrinco(fazendaId, c.brinco_matriz);
      if (!matriz)
        return {
          ok: false,
          motivo: "nao_encontrado",
          mensagem: `Matriz com brinco "${c.brinco_matriz}" não encontrada.`,
        };
      const tipoDb: "monta_natural" | "inseminacao" | "transferencia" =
        c.tipo === "transferencia_embriao" ? "transferencia" : (c.tipo ?? "monta_natural");
      const { error } = await supabase.from("coberturas").insert({
        fazenda_id: fazendaId,
        matriz_id: matriz.id,
        tipo: tipoDb,
        touro_identificacao: c.touro_identificacao ?? null,
        data: c.data ?? new Date().toISOString().slice(0, 10),
      });
      if (error) throw error;
      return { ok: true };
    }

    return { ok: false, motivo: "validacao", mensagem: "Tipo desconhecido." };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const isRede = /network|failed to fetch|load failed|timeout/i.test(msg);
    return {
      ok: false,
      motivo: isRede ? "rede" : "desconhecido",
      mensagem: msg,
    };
  }
}

async function acharAnimalPorBrinco(fazendaId: string, brinco: string) {
  const limpo = brinco.trim();
  const variacoes = [limpo, limpo.padStart(4, "0"), limpo.replace(/^0+/, "")];
  const { data } = await supabase
    .from("animais")
    .select("id, brinco")
    .eq("fazenda_id", fazendaId)
    .in("brinco", Array.from(new Set(variacoes)))
    .limit(1);
  return data?.[0] ?? null;
}
