/**
 * Base URL do backend Express + tRPC do Fazenda Digital.
 *
 * Estratégia:
 *  1. `VITE_API_BASE_URL` (env) tem prioridade absoluta — útil para
 *     dev local ou apontar para staging.
 *  2. Em produção (domínio próprio), usa o mesmo `window.location.origin`
 *     — backend e frontend convivem em https://appfazendadigital.com.
 *  3. No preview Lovable (*.lovable.app) ou outros hosts não oficiais,
 *     redireciona automaticamente para o domínio oficial. Requer que o
 *     backend libere CORS para esses domínios.
 *
 * Para builds mobile (Capacitor / Apple Store / Play Store), defina
 * `VITE_API_BASE_URL=https://appfazendadigital.com` no build.
 */

const PROD_API = "https://appfazendadigital.com";

// Hosts onde o app web "vive" no mesmo domínio do backend.
const SAME_ORIGIN_HOSTS = [
  "appfazendadigital.com",
  "www.appfazendadigital.com",
  "localhost",
  "127.0.0.1",
];

export function getApiBaseUrl(): string {
  const env = (import.meta as { env?: { VITE_API_BASE_URL?: string } }).env?.VITE_API_BASE_URL;
  if (env && env.trim()) return env.replace(/\/$/, "");

  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (SAME_ORIGIN_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
      return window.location.origin;
    }
    // Preview Lovable, share links, Capacitor file://, etc.
    return PROD_API;
  }

  return PROD_API;
}
