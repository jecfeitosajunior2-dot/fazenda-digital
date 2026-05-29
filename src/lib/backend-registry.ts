/**
 * Registry central de status do backend tRPC do Fazenda Digital.
 *
 * Fonte única de verdade para saber quais routers/procedures já estão
 * disponíveis em produção (`appfazendadigital.com/api/trpc`) versus quais
 * ainda estão apenas planejados.
 *
 * Use `isRouterLive("sanitario")` em telas para mostrar `<UnavailableState />`
 * em vez de chamar procedures que vão falhar com 404/PROCEDURE_NOT_FOUND.
 *
 * Quando o backend implementar uma feature, basta mover o nome de
 * `PLANNED_ROUTERS` para `LIVE_ROUTERS` — nenhum outro código muda.
 */

export type BackendRouter =
  // ===== Live (já existem no backend Express+tRPC em produção) =====
  | "auth"
  | "fazenda"
  | "rebanho"
  | "vendas"
  | "custos"
  | "calculadora"
  | "ia"
  | "relatorios"
  | "perfil"
  // ===== Planned (telas existem no front, backend pendente) =====
  | "currais"
  | "pesagens"
  | "admin"
  | "oauth"
  | "sanitario"
  | "reproducao"
  | "gta"
  | "cotacao";

const LIVE_ROUTERS: ReadonlySet<BackendRouter> = new Set([
  "auth",
  "fazenda",
  "perfil",
]);

const PLANNED_ROUTERS: ReadonlyMap<BackendRouter, string> = new Map([
  ["rebanho", "Cadastro de animais por brinco, raça, peso e categoria."],
  ["vendas", "Registro de vendas (cabeças, arroba, valor) e relatórios."],
  ["custos", "Lançamentos de custos por categoria e fornecedor."],
  ["calculadora", "Calculadora de carcaça, arrobas e lucro por cabeça."],
  ["ia", "Análise de currais e estimativa de peso por foto."],
  ["relatorios", "Relatórios consolidados em PDF e CSV."],
  ["currais", "Organização do rebanho por currais e lotes."],
  ["pesagens", "Histórico manual de pesagens com cálculo de GMD."],
  ["admin", "Painel de assinaturas e gestão de usuários."],
  ["oauth", "Troca de código OAuth (Google/Apple) por sessão."],
  ["sanitario", "Calendário de vacinas, vermífugos e período de carência."],
  ["reproducao", "Coberturas, diagnóstico de prenhez e previsão de partos."],
  ["gta", "Emissão e arquivo de Guias de Trânsito Animal."],
  ["cotacao", "Integração com cotação CEPEA/ESALQ da arroba."],
]);

export function isRouterLive(router: BackendRouter): boolean {
  return LIVE_ROUTERS.has(router);
}

export function getRouterDescription(router: BackendRouter): string {
  return PLANNED_ROUTERS.get(router) ?? "Funcionalidade indisponível.";
}

/**
 * Lista somente as features planejadas, ordenadas — útil para telas de
 * roadmap ou para o menu identificar o que mostrar com selo "Em breve".
 */
export function listPlannedRouters(): { router: BackendRouter; description: string }[] {
  return Array.from(PLANNED_ROUTERS.entries()).map(([router, description]) => ({
    router,
    description,
  }));
}
