import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import logoUrl from "@/assets/fazenda-logo.png";

/**
 * Página acessada via link de recuperação de senha enviado por email.
 * O Supabase troca o token do hash por uma sessão temporária e dispara o
 * evento PASSWORD_RECOVERY — só então liberamos o formulário.
 */
export default function ResetPassword() {
  const navigate = useNavigate();
  const { atualizarSenha } = useAuth();
  const [pronto, setPronto] = useState(false);
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  useEffect(() => {
    // Aceita link válido (PASSWORD_RECOVERY) ou sessão já existente.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setPronto(true);
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setPronto(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    if (senha.length < 6) {
      setError("Senha precisa ter ao menos 6 caracteres.");
      return;
    }
    if (senha !== confirmar) {
      setError("As senhas não conferem.");
      return;
    }

    setLoading(true);
    const result = await atualizarSenha(senha);
    setLoading(false);

    if (!result.success) {
      setError(result.error || "Não foi possível atualizar a senha.");
      return;
    }
    setInfo("Senha atualizada! Redirecionando...");
    setTimeout(() => navigate("/", { replace: true }), 1200);
  };

  return (
    <main className="min-h-screen bg-background flex items-start justify-center px-4 pt-12 pb-10">
      <div className="w-full max-w-md">
        <header className="flex flex-col items-center mb-8">
          <div className="w-24 h-24 rounded-3xl bg-secondary flex items-center justify-center mb-5 overflow-hidden">
            <img src={logoUrl} alt="Logo Fazenda Digital" className="w-20 h-20 object-contain" />
          </div>
          <h1 className="text-3xl font-extrabold text-primary">Redefinir senha</h1>
          <p className="text-muted-foreground mt-1 text-center">
            {pronto
              ? "Escolha uma nova senha para sua conta."
              : "Validando link de recuperação..."}
          </p>
        </header>

        {pronto && (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Field label="Nova senha" htmlFor="senha">
              <Lock className="w-5 h-5 text-muted-foreground shrink-0" />
              <input
                id="senha"
                type="password"
                placeholder="••••••••"
                value={senha}
                onChange={(ev) => { setSenha(ev.target.value); setError(""); }}
                autoComplete="new-password"
                className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground"
              />
            </Field>

            <Field label="Confirmar senha" htmlFor="confirmar">
              <Lock className="w-5 h-5 text-muted-foreground shrink-0" />
              <input
                id="confirmar"
                type="password"
                placeholder="••••••••"
                value={confirmar}
                onChange={(ev) => { setConfirmar(ev.target.value); setError(""); }}
                autoComplete="new-password"
                className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground"
              />
            </Field>

            {error && <p className="text-sm text-destructive font-medium" role="alert">{error}</p>}
            {info && <p className="text-sm text-primary font-medium" role="status">{info}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-4 rounded-xl transition-colors disabled:opacity-60"
            >
              {loading ? "Atualizando..." : "Atualizar senha"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-bold text-foreground mb-2">
        {label}
      </label>
      <div className="flex items-center gap-3 bg-card border border-border rounded-xl px-4 py-3 focus-within:ring-2 focus-within:ring-primary/30">
        {children}
      </div>
    </div>
  );
}
