/**
 * Chaves canônicas de cache do React Query.
 * Centralize aqui para invalidações consistentes em mutations.
 */
import type { PeriodoRelatorio } from "@/types/app-router";

export const qk = {
  auth: {
    me: ["auth", "me"] as const,
  },
  fazenda: {
    dashboard: ["fazenda", "dashboard"] as const,
  },
  rebanho: {
    list: ["rebanho", "list"] as const,
  },
  vendas: {
    list: ["vendas", "list"] as const,
  },
  custos: {
    list: ["custos", "list"] as const,
  },
  relatorios: {
    resumo: (periodo: PeriodoRelatorio) =>
      ["relatorios", "resumo", periodo] as const,
  },
  calculadora: {
    historico: ["calculadora", "historico"] as const,
  },
  perfil: {
    obter: ["perfil", "obter"] as const,
  },
  currais: {
    list: ["currais", "list"] as const,
  },
  pesagens: {
    list: ["pesagens", "list"] as const,
  },
  admin: {
    assinaturas: ["admin", "assinaturas"] as const,
    usuarios: ["admin", "usuarios"] as const,
  },
  sanitario: {
    list: ["sanitario", "list"] as const,
    proximas: (dias = 30) => ["sanitario", "proximas", dias] as const,
  },
  reproducao: {
    list: ["reproducao", "list"] as const,
  },
  gta: {
    list: ["gta", "list"] as const,
  },
  cotacao: {
    arroba: (uf: string) => ["cotacao", "arroba", uf] as const,
  },
};
