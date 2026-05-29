import { TRPCClientError } from "@trpc/client";

const NETWORK_PATTERN = /Failed to fetch|NetworkError|fetch failed|TypeError: fetch|ECONN|ENOTFOUND/i;

export type NormalizedAppError = {
  kind: "network" | "auth" | "validation" | "unknown";
  message: string;
  technicalMessage: string;
};

export function normalizeAppError(error: unknown): NormalizedAppError {
  if (error instanceof TRPCClientError) {
    const msg = error.message || "Erro ao comunicar com o servidor.";
    if (NETWORK_PATTERN.test(msg)) {
      return {
        kind: "network",
        message: "Sem conexão com o servidor. Verifique sua internet.",
        technicalMessage: msg,
      };
    }
    return { kind: "unknown", message: msg, technicalMessage: msg };
  }

  if (error instanceof Error) {
    if (NETWORK_PATTERN.test(error.message)) {
      return {
        kind: "network",
        message: "Sem conexão com o servidor. Verifique sua internet.",
        technicalMessage: error.message,
      };
    }
    if (/Unauthorized|JWT|permission|not authenticated/i.test(error.message)) {
      return {
        kind: "auth",
        message: "Sua sessão expirou. Faça login novamente.",
        technicalMessage: error.message,
      };
    }
    if (/could not find the table|PGRST205|schema cache|function .* does not exist/i.test(error.message)) {
      return {
        kind: "validation",
        message: "O banco de dados ainda não foi atualizado. Aplique as migrations do módulo Estoque no Supabase.",
        technicalMessage: error.message,
      };
    }
    if (/invalid|validation|required/i.test(error.message)) {
      return {
        kind: "validation",
        message: "Dados inválidos. Revise os campos informados.",
        technicalMessage: error.message,
      };
    }
    return { kind: "unknown", message: error.message, technicalMessage: error.message };
  }

  const fallback = String(error ?? "Erro inesperado");
  return { kind: "unknown", message: "Erro inesperado.", technicalMessage: fallback };
}
