/**
 * Armazenamento local do token/sessão do Fazenda Digital.
 * Equivalente web do `lib/storage.ts` do app Expo.
 */
const TOKEN_KEY = "fazenda_token";
const EMAIL_KEY = "fazenda_email";

export const authStorage = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clearToken: () => localStorage.removeItem(TOKEN_KEY),
  getEmail: () => localStorage.getItem(EMAIL_KEY) ?? "",
  setEmail: (e: string) => localStorage.setItem(EMAIL_KEY, e),
};
