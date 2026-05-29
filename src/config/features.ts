/**
 * Flags centralizadas de disponibilidade de funcionalidades.
 * Rotas desabilitadas permanecem no código, mas ficam invisíveis na UI
 * e redirecionam se acessadas diretamente.
 */

export type FeatureKey =
  | "sanitario"
  | "estoque"
  | "peso"
  | "curral"
  | "reproducao"
  | "gta"
  | "curral_ia"
  | "peso_ia"
  | "admin";

export type FeatureAvailability = {
  enabled: boolean;
  reason: "under_construction" | "live";
};

const UNDER_CONSTRUCTION: FeatureAvailability = {
  enabled: false,
  reason: "under_construction",
};

const LIVE: FeatureAvailability = {
  enabled: true,
  reason: "live",
};

/**
 * P4.1 — Módulo PESO operacional (persistência real + fila offline).
 * Produção: VITE_FEATURE_PESO_OPERATIONAL=true
 */
export const FEATURE_PESO_OPERATIONAL =
  import.meta.env.VITE_FEATURE_PESO_OPERATIONAL === "true" || import.meta.env.DEV;

/** Mapa feature → disponibilidade (P0.1-A: módulos sem persistência real). */
export const FEATURES: Record<FeatureKey, FeatureAvailability> = {
  sanitario: LIVE,
  estoque: LIVE,
  peso: FEATURE_PESO_OPERATIONAL ? LIVE : UNDER_CONSTRUCTION,
  curral: UNDER_CONSTRUCTION,
  reproducao: UNDER_CONSTRUCTION,
  gta: UNDER_CONSTRUCTION,
  curral_ia: UNDER_CONSTRUCTION,
  peso_ia: UNDER_CONSTRUCTION,
  admin: UNDER_CONSTRUCTION,
};

/** Rota → feature (somente rotas controladas por flag). */
export const ROUTE_FEATURE_MAP: Record<string, FeatureKey> = {
  "/sanitario": "sanitario",
  "/estoque": "estoque",
  "/peso": "peso",
  "/curral": "curral",
  "/reproducao": "reproducao",
  "/gta": "gta",
  "/curral-ia": "curral_ia",
  "/peso-ia": "peso_ia",
  "/admin": "admin",
};

export function getFeature(key: FeatureKey): FeatureAvailability {
  return FEATURES[key];
}

export function isFeatureEnabled(key: FeatureKey): boolean {
  return FEATURES[key].enabled;
}

/** Normaliza path (sem query/hash, sem trailing slash). */
export function normalizeRoutePath(path: string): string {
  const base = path.split("?")[0].split("#")[0];
  if (base.length > 1 && base.endsWith("/")) return base.slice(0, -1);
  return base;
}

export function getFeatureKeyForRoute(path: string): FeatureKey | null {
  return ROUTE_FEATURE_MAP[normalizeRoutePath(path)] ?? null;
}

export function isRouteFeatureEnabled(path: string): boolean {
  const key = getFeatureKeyForRoute(path);
  if (!key) return true;
  return isFeatureEnabled(key);
}

/** Rotas desabilitadas (para filtros de menu/dashboard). */
export const DISABLED_ROUTE_PATHS = Object.entries(ROUTE_FEATURE_MAP)
  .filter(([_, key]) => !isFeatureEnabled(key))
  .map(([route]) => route);

export const UNDER_CONSTRUCTION_MESSAGE =
  "Esta área está em construção e será liberada em breve.";
