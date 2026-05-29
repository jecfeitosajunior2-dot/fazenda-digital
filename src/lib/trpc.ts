import { createTRPCProxyClient, httpBatchLink, TRPCClientError } from "@trpc/client";
import superjson from "superjson";
import { getApiBaseUrl } from "./api-config";
import { authStorage } from "./auth-storage";
import type {
  AppRouter,
  Animal,
  AnimalInput,
  Venda,
  VendaInput,
  Custo,
  CustoInput,
  Usuario,
  DashboardData,
  AnaliseCurral,
  AnalisePeso,
  IAImagemInput,
  PeriodoRelatorio,
  RelatorioResumo,
  ExportInput,
  ExportResult,
  CalculadoraInput,
  CalculadoraResultado,
  CalculadoraHistorico,
  PerfilFazenda,
  PerfilFazendaInput,
  Curral,
  CurralInput,
  Pesagem,
  PesagemInput,
  Assinatura,
  UsuarioAdmin,
  RoleUsuario,
  RegistroSanitario,
  RegistroSanitarioInput,
  RegistroReproducao,
  RegistroReproducaoInput,
  StatusReproducao,
  GTA,
  GTAInput,
  EstadoBR,
  CotacaoArroba,
} from "@/types/app-router";

/**
 * Cliente tRPC vanilla tipado manualmente.
 *
 * Como o backend ainda não exporta `AppRouter`, usamos um wrapper tipado
 * (`api`) abaixo que descreve cada procedure com os tipos de
 * `src/types/app-router.ts`. Quando o backend exportar tipos reais,
 * basta trocar `RawClient` por `createTRPCProxyClient<AppRouter>` e remover
 * o wrapper (assinaturas continuam compatíveis).
 */

// Cliente "cru" — não tipado, usado internamente pelo wrapper `api`.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RawClient = any;

const rawClient: RawClient = createTRPCProxyClient({
  links: [
    httpBatchLink({
      url: `${getApiBaseUrl()}/api/trpc`,
      transformer: superjson,
      headers() {
        const token = authStorage.getToken();
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
      fetch(url, options) {
        return fetch(url, { ...options, credentials: "include" });
      },
    }),
  ],
});

/**
 * API tipada exposta ao app. Cada método retorna a Promise diretamente,
 * espelhando a forma do AppRouter (auth, fazenda, rebanho, vendas, custos).
 */
export const api = {
  auth: {
    login: async (input: { email: string; senha: string }) => {
      const raw = await rawClient.auth.login.mutate(input);
      const { loginResponseSchema, parseOrThrow } = await import("./schemas");
      parseOrThrow(loginResponseSchema, raw, "auth.login");
      return raw as { token: string; usuario: Usuario };
    },
    me: async () => {
      const raw = await rawClient.auth.me.query();
      const { usuarioSchema, parseOrThrow } = await import("./schemas");
      parseOrThrow(usuarioSchema, raw, "auth.me");
      return raw as Usuario;
    },
    logout: () => rawClient.auth.logout.mutate() as Promise<{ ok: true }>,
  },
  fazenda: {
    dashboard: async () => {
      const raw = await rawClient.fazenda.dashboard.query();
      // Validação leve: dashboard tem muitos campos opcionais. Confiamos no
      // contrato e só checamos forma mínima para detectar drift grosseiro.
      if (raw && typeof raw === "object") return raw as DashboardData;
      throw new Error("dashboard: resposta inválida");
    },
  },
  rebanho: {
    listar: () => rawClient.rebanho.listar.query() as Promise<Animal[]>,
    criar: (input: AnimalInput) => rawClient.rebanho.criar.mutate(input) as Promise<Animal>,
    atualizar: (input: { id: string } & Partial<AnimalInput>) =>
      rawClient.rebanho.atualizar.mutate(input) as Promise<Animal>,
    excluir: (input: { id: string }) =>
      rawClient.rebanho.excluir.mutate(input) as Promise<{ ok: true }>,
  },
  vendas: {
    listar: () => rawClient.vendas.listar.query() as Promise<Venda[]>,
    criar: (input: VendaInput) => rawClient.vendas.criar.mutate(input) as Promise<Venda>,
    excluir: (input: { id: string }) =>
      rawClient.vendas.excluir.mutate(input) as Promise<{ ok: true }>,
  },
  custos: {
    listar: () => rawClient.custos.listar.query() as Promise<Custo[]>,
    criar: (input: CustoInput) => rawClient.custos.criar.mutate(input) as Promise<Custo>,
    excluir: (input: { id: string }) =>
      rawClient.custos.excluir.mutate(input) as Promise<{ ok: true }>,
  },
  ia: {
    analisarCurral: (input: IAImagemInput) =>
      rawClient.ia.analisarCurral.mutate(input) as Promise<AnaliseCurral>,
    estimarPeso: (input: IAImagemInput) =>
      rawClient.ia.estimarPeso.mutate(input) as Promise<AnalisePeso>,
  },
  relatorios: {
    resumo: (input: { periodo: PeriodoRelatorio }) =>
      rawClient.relatorios.resumo.query(input) as Promise<RelatorioResumo>,
    exportar: (input: ExportInput) =>
      rawClient.relatorios.exportar.mutate(input) as Promise<ExportResult>,
  },
  calculadora: {
    calcular: (input: CalculadoraInput) =>
      rawClient.calculadora.calcular.mutate(input) as Promise<CalculadoraResultado>,
    historico: () =>
      rawClient.calculadora.historico.query() as Promise<CalculadoraHistorico[]>,
    salvar: (input: CalculadoraInput) =>
      rawClient.calculadora.salvar.mutate(input) as Promise<CalculadoraHistorico>,
    excluir: (input: { id: string }) =>
      rawClient.calculadora.excluir.mutate(input) as Promise<{ ok: true }>,
  },
  perfil: {
    obter: () => rawClient.perfil.obter.query() as Promise<PerfilFazenda>,
    atualizar: (input: PerfilFazendaInput) =>
      rawClient.perfil.atualizar.mutate(input) as Promise<PerfilFazenda>,
    alterarSenha: (input: { senhaAtual: string; novaSenha: string }) =>
      rawClient.perfil.alterarSenha.mutate(input) as Promise<{ ok: true }>,
  },
  currais: {
    listar: () => rawClient.currais.listar.query() as Promise<Curral[]>,
    criar: (input: CurralInput) =>
      rawClient.currais.criar.mutate(input) as Promise<Curral>,
    atualizar: (input: { id: string } & Partial<CurralInput>) =>
      rawClient.currais.atualizar.mutate(input) as Promise<Curral>,
    excluir: (input: { id: string }) =>
      rawClient.currais.excluir.mutate(input) as Promise<{ ok: true }>,
  },
  pesagens: {
    listar: () => rawClient.pesagens.listar.query() as Promise<Pesagem[]>,
    criar: (input: PesagemInput) =>
      rawClient.pesagens.criar.mutate(input) as Promise<Pesagem>,
    excluir: (input: { id: string }) =>
      rawClient.pesagens.excluir.mutate(input) as Promise<{ ok: true }>,
  },
  admin: {
    listarAssinaturas: () =>
      rawClient.admin.listarAssinaturas.query() as Promise<Assinatura[]>,
    listarUsuarios: () =>
      rawClient.admin.listarUsuarios.query() as Promise<UsuarioAdmin[]>,
    atualizarUsuario: (input: { id: string; ativo?: boolean; role?: RoleUsuario }) =>
      rawClient.admin.atualizarUsuario.mutate(input) as Promise<UsuarioAdmin>,
  },
  oauth: {
    trocarCodigo: (input: { provider: "google" | "apple"; code: string }) =>
      rawClient.oauth.trocarCodigo.mutate(input) as Promise<{ token: string; usuario: Usuario }>,
  },
  sanitario: {
    listar: () => rawClient.sanitario.listar.query() as Promise<RegistroSanitario[]>,
    criar: (input: RegistroSanitarioInput) =>
      rawClient.sanitario.criar.mutate(input) as Promise<RegistroSanitario>,
    excluir: (input: { id: string }) =>
      rawClient.sanitario.excluir.mutate(input) as Promise<{ ok: true }>,
    proximas: (input: { dias?: number } = {}) =>
      rawClient.sanitario.proximas.query(input) as Promise<RegistroSanitario[]>,
  },
  reproducao: {
    listar: () => rawClient.reproducao.listar.query() as Promise<RegistroReproducao[]>,
    criar: (input: RegistroReproducaoInput) =>
      rawClient.reproducao.criar.mutate(input) as Promise<RegistroReproducao>,
    atualizar: (
      input: { id: string } & Partial<RegistroReproducaoInput> & {
        status?: StatusReproducao;
        partoData?: string;
        brincoBezerro?: string;
      },
    ) => rawClient.reproducao.atualizar.mutate(input) as Promise<RegistroReproducao>,
    excluir: (input: { id: string }) =>
      rawClient.reproducao.excluir.mutate(input) as Promise<{ ok: true }>,
  },
  gta: {
    listar: () => rawClient.gta.listar.query() as Promise<GTA[]>,
    criar: (input: GTAInput) => rawClient.gta.criar.mutate(input) as Promise<GTA>,
    excluir: (input: { id: string }) =>
      rawClient.gta.excluir.mutate(input) as Promise<{ ok: true }>,
  },
  cotacao: {
    arroba: (input: { uf: EstadoBR }) =>
      rawClient.cotacao.arroba.query(input) as Promise<CotacaoArroba>,
  },
};

// Compat: telas ainda não migradas usam `(trpc as any).fazenda.xxx.query()`.
// Expomos o proxy CRU para esses callers; o caminho moderno é importar `api`.
export const trpc = rawClient;

/** Extrai mensagem amigável de qualquer erro lançado pelo tRPC ou fetch. */
export function extractErrorMessage(err: unknown): string {
  if (err instanceof TRPCClientError) {
    return err.message || "Erro ao comunicar com o servidor.";
  }
  if (err instanceof Error) {
    if (/Failed to fetch|NetworkError|fetch/i.test(err.message)) {
      return "Sem conexão com o servidor. Verifique sua internet.";
    }
    return err.message;
  }
  return "Erro inesperado.";
}

/** Detecta erros de rede (backend offline / CORS / DNS). */
export function isNetworkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /Failed to fetch|NetworkError|fetch failed|TypeError: fetch|ECONN/i.test(msg);
}

export type { AppRouter };
