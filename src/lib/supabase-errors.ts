/** Erros PostgREST/Supabase quando tabela ou RPC ainda não existe no banco remoto. */
export function isSchemaMissingError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /could not find the table|PGRST205|schema cache|function .* does not exist/i.test(msg);
}

export function friendlySupabaseError(error: unknown): string {
  if (isSchemaMissingError(error)) {
    return "O módulo Estoque ainda não foi ativado no banco. No Lovable, abra Database → SQL e execute as migrations de insumos (ou peça ao suporte para aplicar).";
  }
  if (error instanceof Error && error.message) return error.message;
  return "Erro inesperado ao comunicar com o banco.";
}
