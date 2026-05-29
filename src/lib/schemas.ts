import { z } from "zod";

/**
 * Schemas zod que validam respostas do backend tRPC em runtime.
 *
 * Por que existe: o tipo TypeScript em `app-router.ts` é apenas uma promessa
 * de compilação. Se o backend mudar um nome de campo ou enviar `null` onde
 * esperávamos `string`, o app explode em qualquer lugar com erro confuso.
 * Validar na fronteira torna o erro localizado e tratável.
 *
 * Use `parseOrFallback(schema, data, fallback)` em queries para nunca quebrar
 * a UI por causa de um campo inesperado.
 */

// ===== Primitivos =====
const dateLike = z.union([z.string(), z.date()]).transform((v) =>
  v instanceof Date ? v.toISOString() : v,
);

// ===== Auth =====
export const usuarioSchema = z.object({
  id: z.string(),
  nome: z.string(),
  email: z.string(),
  role: z.enum(["admin", "user", "produtor", "operador"]).optional(),
  fazenda: z.string().optional().nullable(),
}).passthrough();

export const loginResponseSchema = z.object({
  token: z.string(),
  usuario: usuarioSchema,
}).passthrough();

// ===== Domínio =====
export const animalSchema = z.object({
  id: z.string(),
  nome: z.string(),
  brinco: z.string(),
  categoria: z.enum(["Boi", "Vaca", "Bezerro", "Bezerra", "Novilha"]),
  peso: z.number().nullable().optional(),
  dataNascimento: dateLike.nullable().optional(),
  curralId: z.string().nullable().optional(),
  criadoEm: dateLike.optional(),
  atualizadoEm: dateLike.optional(),
});

export const vendaSchema = z.object({
  id: z.string(),
  data: dateLike,
  comprador: z.string(),
  quantidade: z.number(),
  arrobas: z.number(),
  valorArroba: z.number().nullable().optional(),
  valorTotal: z.number(),
  observacao: z.string().nullable().optional(),
  criadoEm: dateLike.optional(),
});

export const custoSchema = z.object({
  id: z.string(),
  data: dateLike,
  categoria: z.string(),
  descricao: z.string(),
  valor: z.number(),
  observacao: z.string().nullable().optional(),
  criadoEm: dateLike.optional(),
});

export const dashboardSchema = z.object({
  totalAnimais: z.number().default(0),
  totalVendas: z.number().default(0),
  totalCustos: z.number().default(0),
  lucroLiquido: z.number().default(0),
  // Demais campos opcionais — validação leve para não quebrar com expansão.
}).passthrough();

// ===== Helpers =====

/**
 * Tenta validar `data` com `schema`. Se falhar, loga aviso e retorna `fallback`.
 * Use em queries para nunca quebrar a UI por causa de drift de schema.
 */
export function parseOrFallback<T>(
  schema: z.ZodType<T>,
  data: unknown,
  fallback: T,
  context = "backend",
): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  // Log estruturado — facilita identificar drift entre back e front.
  // eslint-disable-next-line no-console
  console.warn(`[schema:${context}] resposta inválida; usando fallback`, {
    issues: result.error.issues.slice(0, 3),
  });
  return fallback;
}

/**
 * Variante que lança erro tipado em vez de fallback.
 * Use quando a tela depende criticamente do dado para funcionar.
 */
export function parseOrThrow<T>(
  schema: z.ZodType<T>,
  data: unknown,
  context = "backend",
): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new Error(
    `Resposta inválida do servidor (${context}): ${result.error.issues[0]?.message ?? "formato inesperado"}`,
  );
}
