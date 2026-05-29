/**
 * Ponte de tipos com o backend tRPC.
 *
 * ============================================================================
 * COMO TROCAR PARA O AppRouter REAL (passo único, ~5 minutos):
 * ============================================================================
 *
 * 1) No backend (repo Express+tRPC), exporte o tipo do router raiz:
 *
 *    // server/src/router.ts (no backend)
 *    export type AppRouter = typeof appRouter;
 *
 * 2) Publique o tipo de uma destas formas:
 *
 *    a) Workspace monorepo: adicione o backend como dependência:
 *         "fazenda-server": "workspace:*"
 *       e depois:
 *         import type { AppRouter } from "fazenda-server";
 *
 *    b) Pacote npm privado (@fazenda/server-types) com apenas os .d.ts.
 *
 *    c) Symlink dev: rode `npm link` no backend e `npm link fazenda-server` aqui.
 *
 * 3) Substitua o conteúdo deste arquivo por:
 *
 *      export type { AppRouter } from "fazenda-server";
 *
 * 4) Apague src/types/app-router.ts (stub manual) e ajuste imports
 *    de tipos de domínio (Animal, Venda, etc.) para virem do backend
 *    via `inferRouterOutputs<AppRouter>` do @trpc/server:
 *
 *      import type { inferRouterOutputs } from "@trpc/server";
 *      import type { AppRouter } from "@/types/backend";
 *      type RouterOutput = inferRouterOutputs<AppRouter>;
 *      export type Animal = RouterOutput["rebanho"]["listar"][number];
 *
 * 5) Em src/lib/trpc.ts, troque `RawClient = any` por:
 *
 *      const rawClient = createTRPCProxyClient<AppRouter>({ ... });
 *
 *    e remova os `as Promise<...>` espalhados — vão ficar redundantes.
 *
 * ============================================================================
 * Enquanto o backend não publica tipos, mantemos o stub manual em
 * `src/types/app-router.ts` e este arquivo apenas re-exporta.
 * ============================================================================
 */

export type { AppRouter } from "./app-router";
