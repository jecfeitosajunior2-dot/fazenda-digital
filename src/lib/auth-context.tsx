import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { authStorage } from "./auth-storage";
import { authXhr, extractAuthMessage, isFetchFailure, pickSession } from "./auth-xhr";

export interface UsuarioApp {
  id: string;
  nome: string;
  email: string;
  fazenda?: string | null;
}

interface AuthContextType {
  usuario: UsuarioApp | null;
  session: Session | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (email: string, senha: string) => Promise<{ success: boolean; error?: string }>;
  cadastrar: (input: {
    email: string;
    senha: string;
    nome: string;
    fazenda?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  solicitarReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  atualizarSenha: (novaSenha: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const AUTH_TEMPORARILY_DISABLED = false;
const DEMO_USER: UsuarioApp = {
  id: "demo-local",
  nome: "Produtor",
  email: "teste@fazendadigital.local",
  fazenda: "Fazenda Digital",
};

/**
 * Provider de auth via Lovable Cloud (Supabase).
 *
 * Padrão recomendado:
 *  1. Registra o listener `onAuthStateChange` ANTES de chamar `getSession()`
 *     para não perder eventos disparados durante a hidratação.
 *  2. Mantém apenas estado síncrono dentro do callback (sem awaits) — qualquer
 *     fetch adicional roda em `setTimeout` para evitar deadlocks do client.
 *  3. Deriva `usuario` (forma usada pelo app) a partir do `User` + perfil.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [usuario, setUsuario] = useState<UsuarioApp | null>(AUTH_TEMPORARILY_DISABLED ? DEMO_USER : null);
  const [loading, setLoading] = useState(!AUTH_TEMPORARILY_DISABLED);

  const hydrateProfile = useCallback(async (user: User) => {
    // Lê perfil; se não existir ainda (raro, trigger costuma criar), cai no metadata.
    const { data } = await supabase
      .from("profiles")
      .select("nome, fazenda, email")
      .eq("id", user.id)
      .maybeSingle();

    const nome =
      data?.nome ??
      (user.user_metadata?.nome as string | undefined) ??
      user.email?.split("@")[0] ??
      "Produtor";

    setUsuario({
      id: user.id,
      nome,
      email: data?.email ?? user.email ?? "",
      fazenda: data?.fazenda ?? (user.user_metadata?.fazenda as string | undefined) ?? null,
    });
    if (user.email) authStorage.setEmail(user.email);
  }, []);

  useEffect(() => {
    if (AUTH_TEMPORARILY_DISABLED) {
      setUsuario(DEMO_USER);
      setLoading(false);
      return;
    }

    // 1) Listener primeiro.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession?.user) {
        // Defer para evitar deadlock dentro do callback.
        setTimeout(() => {
          hydrateProfile(newSession.user).catch(() => {
            /* sem perfil ainda — usuário continua logado mesmo assim */
          });
        }, 0);
      } else {
        setUsuario(null);
      }
    });

    // 2) Restaura sessão existente.
    supabase.auth.getSession().then(({ data: { session: existing } }) => {
      setSession(existing);
      if (existing?.user) {
        hydrateProfile(existing.user).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [hydrateProfile]);

  const refresh = useCallback(async () => {
    if (AUTH_TEMPORARILY_DISABLED) {
      setUsuario(DEMO_USER);
      return;
    }
    const { data } = await supabase.auth.getUser();
    if (data.user) await hydrateProfile(data.user);
  }, [hydrateProfile]);

  const login = async (email: string, senha: string) => {
    const cleanEmail = email.trim();
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: senha,
      });
      if (error) return { success: false, error: traduzirErro(error.message) };
      return { success: true };
    } catch (err) {
      if (!isFetchFailure(err)) return { success: false, error: traduzirErro(String(err)) };
      try {
        const payload = await authXhr("token?grant_type=password", { email: cleanEmail, password: senha });
        const fallbackSession = pickSession(payload);
        if (!fallbackSession) return { success: false, error: traduzirErro(extractAuthMessage(payload)) };
        const { error } = await supabase.auth.setSession({
          access_token: fallbackSession.access_token,
          refresh_token: fallbackSession.refresh_token,
        });
        if (error) return { success: false, error: traduzirErro(error.message) };
        return { success: true };
      } catch (fallbackErr) {
        return { success: false, error: traduzirErro(fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)) };
      }
    }
  };

  const cadastrar = async (input: { email: string; senha: string; nome: string; fazenda?: string }) => {
    const redirectUrl = `${window.location.origin}/`;
    const cleanEmail = input.email.trim();
    const metadata = { nome: input.nome, fazenda: input.fazenda ?? null };
    try {
      const { error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: input.senha,
        options: {
          emailRedirectTo: redirectUrl,
          data: metadata,
        },
      });
      if (error) return { success: false, error: traduzirErro(error.message) };
      return { success: true };
    } catch (err) {
      if (!isFetchFailure(err)) return { success: false, error: traduzirErro(String(err)) };
      try {
        const payload = await authXhr(`signup?redirect_to=${encodeURIComponent(redirectUrl)}`, {
          email: cleanEmail,
          password: input.senha,
          data: metadata,
        });
        const fallbackSession = pickSession(payload);
        if (fallbackSession) {
          const { error } = await supabase.auth.setSession({
            access_token: fallbackSession.access_token,
            refresh_token: fallbackSession.refresh_token,
          });
          if (error) return { success: false, error: traduzirErro(error.message) };
        }
        return { success: true };
      } catch (fallbackErr) {
        return { success: false, error: traduzirErro(fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)) };
      }
    }
  };

  const solicitarReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) return { success: false, error: traduzirErro(error.message) };
    return { success: true };
  };

  const atualizarSenha = async (novaSenha: string) => {
    const { error } = await supabase.auth.updateUser({ password: novaSenha });
    if (error) return { success: false, error: traduzirErro(error.message) };
    return { success: true };
  };

  const logout = async () => {
    if (AUTH_TEMPORARILY_DISABLED) {
      setUsuario(DEMO_USER);
      setSession(null);
      return;
    }
    // scope:'local' não faz request ao servidor — apenas limpa a sessão localmente.
    // Evita travar quando offline ou o servidor demora.
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch { /* ignore */ }
    authStorage.clearToken();
    setUsuario(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        usuario,
        session,
        isAuthenticated: AUTH_TEMPORARILY_DISABLED || !!session,
        loading,
        login,
        cadastrar,
        solicitarReset,
        atualizarSenha,
        logout,
        refresh,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth deve ser usado dentro de AuthProvider");
  return ctx;
}

function traduzirErro(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("failed to fetch") || m.includes("falha de conexão") || m.includes("networkerror")) {
    return "Não foi possível conectar ao servidor de autenticação. Recarregue a página e tente novamente.";
  }
  if (m.includes("invalid login")) return "Email ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme seu email antes de entrar.";
  if (m.includes("user already registered")) return "Este email já está cadastrado.";
  if (m.includes("weak_password") || m.includes("known to be weak") || m.includes("pwned")) {
    return "Essa senha é fraca. Use letras, números e símbolos.";
  }
  if (m.includes("password")) return "Senha inválida (mínimo 6 caracteres).";
  if (m.includes("rate limit")) return "Muitas tentativas. Aguarde alguns minutos.";
  return msg;
}
