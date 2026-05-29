import type { Session } from "@supabase/supabase-js";

type AuthPayload = Record<string, unknown>;

export interface AuthXhrResponse {
  access_token?: string;
  refresh_token?: string;
  session?: Session;
  user?: unknown;
  error?: string;
  error_description?: string;
  msg?: string;
  message?: string;
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export function isFetchFailure(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /failed to fetch|networkerror|load failed|fetch/i.test(msg);
}

export function extractAuthMessage(payload: AuthXhrResponse) {
  return payload.message || payload.error_description || payload.msg || payload.error || "Falha na autenticação.";
}

export function authXhr(path: string, payload: AuthPayload): Promise<AuthXhrResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${SUPABASE_URL}/auth/v1/${path}`, true);
    xhr.setRequestHeader("Content-Type", "application/json;charset=UTF-8");
    xhr.setRequestHeader("apikey", SUPABASE_KEY);
    xhr.setRequestHeader("Authorization", `Bearer ${SUPABASE_KEY}`);
    xhr.onload = () => {
      let body: AuthXhrResponse = {};
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        body = { message: xhr.responseText || "Resposta inválida do servidor." };
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new Error(extractAuthMessage(body)));
    };
    xhr.onerror = () => reject(new Error("Falha de conexão com o servidor de autenticação."));
    xhr.ontimeout = () => reject(new Error("Tempo esgotado ao conectar na autenticação."));
    xhr.timeout = 15000;
    xhr.send(JSON.stringify(payload));
  });
}

export function pickSession(payload: AuthXhrResponse): Session | null {
  if (payload.session?.access_token && payload.session?.refresh_token) return payload.session;
  if (payload.access_token && payload.refresh_token) {
    return {
      access_token: payload.access_token,
      refresh_token: payload.refresh_token,
      token_type: "bearer",
      user: payload.user,
    } as Session;
  }
  return null;
}