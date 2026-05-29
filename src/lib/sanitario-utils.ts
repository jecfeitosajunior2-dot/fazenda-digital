export type UnidadeSanitaria = "ml" | "dose";

export const moedaSanitario = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

export const normalizarProduto = (valor: string | null | undefined) => (valor ?? "").trim().toLowerCase();

export const chaveProdutoSanitario = (
  nome: string,
  categoria: string | null | undefined,
  unidade: string,
) => `${normalizarProduto(nome)}|${normalizarProduto(categoria)}|${unidade}`;

export interface AplicacaoResumo {
  id: string;
  produto_id: string | null;
  produto_nome: string;
  categoria: string | null;
  unidade: string;
  data: string;
  animais_ids: string[];
  proxima_aplicacao: string | null;
  carencia_dias: number;
  qtd_animais: number;
  produto_nome_display?: string;
}

export interface AnimalSanitarioLite {
  id: string;
  brinco: string;
  categoria: string | null;
}
