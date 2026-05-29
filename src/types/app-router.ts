/**
 * Tipos manuais do AppRouter do backend Express + tRPC do Fazenda Digital.
 *
 * Estes tipos descrevem a "forma" dos procedures que o front consome.
 * Substitua por `import type { AppRouter } from "@fazenda/server"` quando
 * o backend exportar tipos compartilhados via workspace/npm.
 *
 * Convenções:
 *  - input: payload aceito pela mutation/query
 *  - output: resposta esperada
 *
 * Use com `createTRPCReact<AppRouter>()` em src/lib/trpc.ts.
 */

// ===== Domínio =====

export type Categoria = "Boi" | "Vaca" | "Bezerro" | "Bezerra" | "Novilha";

export interface Animal {
  id: string;
  nome: string;
  brinco: string;
  categoria: Categoria;
  peso?: number | null;
  dataNascimento?: string | null;
  curralId?: string | null;
  criadoEm?: string;
  atualizadoEm?: string;
}

export interface AnimalInput {
  nome?: string;
  brinco: string;
  categoria: Categoria;
  peso?: number | null;
  dataNascimento?: string | null;
  curralId?: string | null;
}

export interface Venda {
  id: string;
  data: string;                 // ISO yyyy-mm-dd
  comprador: string;
  quantidade: number;           // cabeças
  arrobas: number;              // total de arrobas vendidas
  valorArroba?: number | null;  // R$/@ (opcional, valorTotal é a fonte de verdade)
  valorTotal: number;           // R$
  observacao?: string | null;
  criadoEm?: string;
}

export interface VendaInput {
  data: string;
  comprador: string;
  quantidade: number;
  arrobas: number;
  valorArroba?: number;
  valorTotal: number;
  observacao?: string;
}

export type CategoriaCusto =
  | "Ração"
  | "Medicamento"
  | "Pasto"
  | "Manejo"
  | "Mão de obra"
  | "Outros";

export interface Custo {
  id: string;
  data: string;                 // ISO yyyy-mm-dd
  categoria: CategoriaCusto;
  descricao: string;
  valor: number;
  observacao?: string | null;
  criadoEm?: string;
}

export interface CustoInput {
  data: string;
  categoria: CategoriaCusto;
  descricao: string;
  valor: number;
  observacao?: string;
}

export interface Usuario {
  id: string;
  nome: string;
  email: string;
  role?: "user" | "admin";
}

export interface ComposicaoFatia {
  label: string;
  value: number;
  color?: string;
}

export interface DashboardData {
  totalAnimais: number;
  totalArrobas: number;
  faturamentoTotal: number;
  custosTotal: number;
  lucroTotal: number;
  mediaPeso: number;
  vendas: number;
  composicao: ComposicaoFatia[];
}

// ===== Relatórios =====

export type PeriodoRelatorio = "mes" | "trimestre" | "ano";

export interface RelatorioResumo {
  faturamento: number;
  custos: number;
  lucro: number;
  totalCabecas: number;
  totalArrobas: number;
  vendasMes: number[];   // 12 posições
  custosMes: number[];   // 12 posições
  periodo: PeriodoRelatorio;
}

export type FormatoExport = "pdf" | "csv";

export interface ExportInput {
  periodo: PeriodoRelatorio;
  formato: FormatoExport;
}

export interface ExportResult {
  arquivo: string;       // base64 do conteúdo
  mimeType: string;      // ex: application/pdf, text/csv
  nome: string;          // sugestão de nome do arquivo
}

// ===== Calculadora =====

export interface CalculadoraInput {
  pesoVivo: number;
  rendimento: number;    // %
  valorArroba: number;   // R$/@
  custoCabeca: number;
  cabecas: number;
}

export interface CalculadoraResultado {
  carcacaKg: number;
  arrobas: number;
  valorPorCabeca: number;
  lucroPorCabeca: number;
  totalArrobas: number;
  totalValor: number;
  totalLucro: number;
}

export interface CalculadoraHistorico {
  id: string;
  criadoEm: string;
  input: CalculadoraInput;
  resultado: CalculadoraResultado;
}

// ===== Perfil / Fazenda =====

export interface PerfilFazenda {
  nome: string;
  email: string;
  fazenda: string;
  cidade: string;
  uf: string;
  hectares: number | null;
  notificacoes: boolean;
  tema: "claro" | "escuro";
}

export type PerfilFazendaInput = Partial<PerfilFazenda>;

// ===== Currais =====

export interface Curral {
  id: string;
  nome: string;
  capacidade: number;
  ocupacao: number;
  pasto?: string | null;
  observacao?: string | null;
  criadoEm?: string;
}

export interface CurralInput {
  nome: string;
  capacidade: number;
  ocupacao?: number;
  pasto?: string;
  observacao?: string;
}

// ===== Pesagens =====

export interface Pesagem {
  id: string;
  brinco: string;
  data: string;            // ISO yyyy-mm-dd
  pesoKg: number;
  pesoAnteriorKg?: number | null;
  observacao?: string | null;
  criadoEm?: string;
}

export interface PesagemInput {
  brinco: string;
  data: string;
  pesoKg: number;
  pesoAnteriorKg?: number;
  observacao?: string;
}

// ===== Admin =====

export type StatusAssinatura = "ativa" | "pendente" | "cancelada";
export type RoleUsuario = "admin" | "produtor" | "operador";

export interface Assinatura {
  id: string;
  usuario: string;
  email: string;
  plano: string;
  status: StatusAssinatura;
  proximoPagamento?: string | null;
  valor: number;
}

export interface UsuarioAdmin {
  id: string;
  nome: string;
  email: string;
  role: RoleUsuario;
  ativo: boolean;
  ultimoAcesso?: string | null;
}

// ===== Sanitário =====

export type TipoSanitario = "Vacina" | "Vermífugo" | "Medicamento" | "Mineral" | "Outro";

export interface RegistroSanitario {
  id: string;
  data: string;                 // ISO yyyy-mm-dd
  tipo: TipoSanitario;
  produto: string;
  brincos: string[];            // animais aplicados (vazio = lote inteiro)
  curralId?: string | null;
  dose?: string;                // "5ml", "1 comprimido"
  carenciaDias?: number | null; // dias até abate liberado
  proximaAplicacao?: string | null; // ISO — para alerta no dashboard
  veterinario?: string | null;
  observacao?: string | null;
  criadoEm?: string;
}

export interface RegistroSanitarioInput {
  data: string;
  tipo: TipoSanitario;
  produto: string;
  brincos?: string[];
  curralId?: string;
  dose?: string;
  carenciaDias?: number;
  proximaAplicacao?: string;
  veterinario?: string;
  observacao?: string;
}

// ===== Reprodução =====

export type TipoCobertura = "IATF" | "Monta natural" | "IA convencional" | "Repasse";
export type StatusReproducao = "coberta" | "prenhez_confirmada" | "vazia" | "parida" | "perda";

export interface RegistroReproducao {
  id: string;
  brincoMatriz: string;
  brincoPai?: string | null;     // touro ou doador
  data: string;                  // ISO da cobertura
  tipo: TipoCobertura;
  status: StatusReproducao;
  previsaoParto?: string | null; // ISO calculado: data + 283 dias
  diagnosticoData?: string | null;
  partoData?: string | null;
  brincoBezerro?: string | null;
  observacao?: string | null;
  criadoEm?: string;
}

export interface RegistroReproducaoInput {
  brincoMatriz: string;
  brincoPai?: string;
  data: string;
  tipo: TipoCobertura;
  status?: StatusReproducao;
  observacao?: string;
}

// ===== GTA =====

export interface GTA {
  id: string;
  numero: string;                // número da guia
  emissao: string;               // ISO
  origem: string;                // fazenda origem
  destino: string;               // fazenda/frigorífico destino
  finalidade: "Abate" | "Engorda" | "Reprodução" | "Recria" | "Outro";
  quantidade: number;
  veiculoPlaca?: string | null;
  motorista?: string | null;
  vendaId?: string | null;
  arquivoUrl?: string | null;    // PDF anexado
  observacao?: string | null;
  criadoEm?: string;
}

export interface GTAInput {
  numero: string;
  emissao: string;
  origem: string;
  destino: string;
  finalidade: GTA["finalidade"];
  quantidade: number;
  veiculoPlaca?: string;
  motorista?: string;
  vendaId?: string;
  observacao?: string;
}

// ===== Cotação =====

export type EstadoBR =
  | "AC" | "AL" | "AP" | "AM" | "BA" | "CE" | "DF" | "ES" | "GO" | "MA"
  | "MT" | "MS" | "MG" | "PA" | "PB" | "PR" | "PE" | "PI" | "RJ" | "RN"
  | "RS" | "RO" | "RR" | "SC" | "SP" | "SE" | "TO";

export interface CotacaoArroba {
  uf: EstadoBR;
  valor: number;          // R$/@
  variacao: number;       // % vs dia anterior
  data: string;           // ISO da cotação
  fonte: string;          // "CEPEA/ESALQ"
}

// ===== IA =====

export interface AnaliseCurralComposicao {
  categoria: string;
  quantidade: number;
}

export interface AnaliseCurral {
  totalAnimais: number;
  composicao: AnaliseCurralComposicao[];
  observacoes?: string;
  confianca: number; // 0..1
}

export interface AnalisePeso {
  pesoEstimadoKg: number;
  arrobas: number;
  confianca: number; // 0..1
  categoria?: string;
  observacoes?: string;
}

export interface IAImagemInput {
  imagem: string;        // base64 (sem prefixo data:)
  mimeType: string;      // ex: image/jpeg
}

// ===== Shape dos procedures =====
//
// Esta estrutura é compatível com o tipo que o tRPC infere internamente:
// cada procedure expõe `_def.input` e `_def.output` para o `createTRPCReact`
// gerar hooks tipados. Abaixo escrevemos a forma simplificada.

type Query<I, O> = {
  _type: "query";
  input: I;
  output: O;
};

type Mutation<I, O> = {
  _type: "mutation";
  input: I;
  output: O;
};

export interface AppRouter {
  auth: {
    login: Mutation<{ email: string; senha: string }, { token: string; usuario: Usuario }>;
    me: Query<void, Usuario>;
    logout: Mutation<void, { ok: true }>;
  };
  fazenda: {
    dashboard: Query<void, DashboardData>;
  };
  rebanho: {
    listar: Query<void, Animal[]>;
    obter: Query<{ id: string }, Animal>;
    criar: Mutation<AnimalInput, Animal>;
    atualizar: Mutation<{ id: string } & Partial<AnimalInput>, Animal>;
    excluir: Mutation<{ id: string }, { ok: true }>;
  };
  vendas: {
    listar: Query<void, Venda[]>;
    criar: Mutation<VendaInput, Venda>;
    excluir: Mutation<{ id: string }, { ok: true }>;
  };
  custos: {
    listar: Query<void, Custo[]>;
    criar: Mutation<CustoInput, Custo>;
    excluir: Mutation<{ id: string }, { ok: true }>;
  };
  ia: {
    analisarCurral: Mutation<IAImagemInput, AnaliseCurral>;
    estimarPeso: Mutation<IAImagemInput, AnalisePeso>;
  };
  relatorios: {
    resumo: Query<{ periodo: PeriodoRelatorio }, RelatorioResumo>;
    exportar: Mutation<ExportInput, ExportResult>;
  };
  calculadora: {
    calcular: Mutation<CalculadoraInput, CalculadoraResultado>;
    historico: Query<void, CalculadoraHistorico[]>;
    salvar: Mutation<CalculadoraInput, CalculadoraHistorico>;
    excluir: Mutation<{ id: string }, { ok: true }>;
  };
  perfil: {
    obter: Query<void, PerfilFazenda>;
    atualizar: Mutation<PerfilFazendaInput, PerfilFazenda>;
    alterarSenha: Mutation<{ senhaAtual: string; novaSenha: string }, { ok: true }>;
  };
  currais: {
    listar: Query<void, Curral[]>;
    criar: Mutation<CurralInput, Curral>;
    atualizar: Mutation<{ id: string } & Partial<CurralInput>, Curral>;
    excluir: Mutation<{ id: string }, { ok: true }>;
  };
  pesagens: {
    listar: Query<void, Pesagem[]>;
    criar: Mutation<PesagemInput, Pesagem>;
    excluir: Mutation<{ id: string }, { ok: true }>;
  };
  admin: {
    listarAssinaturas: Query<void, Assinatura[]>;
    listarUsuarios: Query<void, UsuarioAdmin[]>;
    atualizarUsuario: Mutation<{ id: string; ativo?: boolean; role?: RoleUsuario }, UsuarioAdmin>;
  };
  oauth: {
    trocarCodigo: Mutation<{ provider: "google" | "apple"; code: string }, { token: string; usuario: Usuario }>;
  };
  sanitario: {
    listar: Query<void, RegistroSanitario[]>;
    criar: Mutation<RegistroSanitarioInput, RegistroSanitario>;
    excluir: Mutation<{ id: string }, { ok: true }>;
    proximas: Query<{ dias?: number }, RegistroSanitario[]>;
  };
  reproducao: {
    listar: Query<void, RegistroReproducao[]>;
    criar: Mutation<RegistroReproducaoInput, RegistroReproducao>;
    atualizar: Mutation<{ id: string } & Partial<RegistroReproducaoInput> & { status?: StatusReproducao; partoData?: string; brincoBezerro?: string }, RegistroReproducao>;
    excluir: Mutation<{ id: string }, { ok: true }>;
  };
  gta: {
    listar: Query<void, GTA[]>;
    criar: Mutation<GTAInput, GTA>;
    excluir: Mutation<{ id: string }, { ok: true }>;
  };
  cotacao: {
    arroba: Query<{ uf: EstadoBR }, CotacaoArroba>;
  };
}
