import type { AplicacaoSanitariaRow } from "@/hooks/useAnimalHistorico";

/** Normaliza brinco para comparação (remove zeros à esquerda, #, espaços). */
export function normalizarBrinco(brinco: string): string {
  return brinco.trim().replace(/^#/, "").replace(/^0+/, "") || "0";
}

/** Verifica se uma aplicação sanitária inclui o animal (por ID ou brinco no resumo). */
export function aplicacaoIncluiAnimal(
  aplicacao: Pick<AplicacaoSanitariaRow, "animais_ids" | "brincos_resumo">,
  animalId: string,
  brinco: string,
): boolean {
  if (aplicacao.animais_ids?.includes(animalId)) return true;
  if (!brinco || !aplicacao.brincos_resumo) return false;

  const alvo = normalizarBrinco(brinco);
  const partes = aplicacao.brincos_resumo.split(/[,;]+/);
  return partes.some((p) => normalizarBrinco(p) === alvo);
}

export function formatarDoseSanitaria(dose: number, unidade: "ml" | "dose"): string {
  const valor = Number.isInteger(dose) ? String(dose) : dose.toFixed(1).replace(".", ",");
  return unidade === "ml" ? `${valor} ml` : `${valor} dose${dose === 1 ? "" : "s"}`;
}

export function formatarMoeda(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });
}
