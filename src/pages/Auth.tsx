import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Mail, Lock, User, Tractor } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { authStorage } from "@/lib/auth-storage";
import logoUrl from "@/assets/fazenda-logo.png";

type Modo = "login" | "cadastro" | "esqueci";

export default function Auth() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, cadastrar, solicitarReset, isAuthenticated } = useAuth();

  const [modo, setModo] = useState<Modo>("login");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [nome, setNome] = useState("");
  const [fazenda, setFazenda] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const from = (location.state as { from?: string } | null)?.from ?? "/";

  useEffect(() => {
    if (isAuthenticated) navigate(from, { replace: true });
  }, [isAuthenticated, navigate, from]);

  useEffect(() => {
    const e = authStorage.getEmail();
    if (e) setEmail(e);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    if (!email.trim()) {
      setError("Informe seu email.");
      return;
    }

    if (modo === "esqueci") {
      setLoading(true);
      const result = await solicitarReset(email);
      setLoading(false);
      if (!result.success) {
        setError(result.error || "Não foi possível enviar o email.");
        return;
      }
      setInfo("Se este email estiver cadastrado, enviamos um link para redefinir sua senha.");
      return;
    }

    if (!senha.trim()) {
      setError("Preencha a senha.");
      return;
    }
    if (modo === "cadastro" && !nome.trim()) {
      setError("Informe seu nome.");
      return;
    }
    if (senha.length < 6) {
      setError("Senha precisa ter ao menos 6 caracteres.");
      return;
    }

    setLoading(true);
    const result =
      modo === "login"
        ? await login(email, senha)
        : await cadastrar({ email, senha, nome: nome.trim(), fazenda: fazenda.trim() || undefined });
    setLoading(false);

    if (!result.success) {
      setError(result.error || "Não foi possível continuar.");
      return;
    }

    if (modo === "cadastro") {
      setInfo("Conta criada! Entrando...");
    }
  };

  const subtitulo =
    modo === "login" ? "Entre na sua conta"
    : modo === "cadastro" ? "Crie sua conta"
    : "Recuperar senha";

  const labelBotao = loading
    ? (modo === "login" ? "Entrando..." : modo === "cadastro" ? "Criando conta..." : "Enviando...")
    : (modo === "login" ? "Entrar" : modo === "cadastro" ? "Criar conta" : "Enviar link de recuperação");

  return (
    <main className="min-h-screen bg-background flex items-start justify-center px-4 pt-12 pb-10">
      <div className="w-full max-w-md">
        <header className="flex flex-col items-center mb-8">
          <div className="w-24 h-24 rounded-3xl bg-secondary flex items-center justify-center mb-5 overflow-hidden">
            <img src={logoUrl} alt="Logo Fazenda Digital" className="w-20 h-20 object-contain" />
          </div>
          <h1 className="text-3xl font-extrabold text-primary">Fazenda Digital</h1>
          <p className="text-muted-foreground mt-1">{subtitulo}</p>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {modo === "cadastro" && (
            <>
              <Field label="Nome" htmlFor="nome">
                <User className="w-5 h-5 text-muted-foreground shrink-0" />
                <input
                  id="nome"
                  type="text"
                  placeholder="Seu nome"
                  value={nome}
                  onChange={(ev) => { setNome(ev.target.value); setError(""); }}
                  autoComplete="name"
                  className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground"
                />
              </Field>

              <Field label="Fazenda (opcional)" htmlFor="fazenda">
                <Tractor className="w-5 h-5 text-muted-foreground shrink-0" />
                <input
                  id="fazenda"
                  type="text"
                  placeholder="Nome da fazenda"
                  value={fazenda}
                  onChange={(ev) => { setFazenda(ev.target.value); setError(""); }}
                  autoComplete="organization"
                  className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground"
                />
              </Field>
            </>
          )}

          <Field label="Email" htmlFor="email">
            <Mail className="w-5 h-5 text-muted-foreground shrink-0" />
            <input
              id="email"
              type="email"
              placeholder="seu@email.com"
              value={email}
              onChange={(ev) => { setEmail(ev.target.value); setError(""); }}
              autoComplete="email"
              className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground"
            />
          </Field>

          {modo !== "esqueci" && (
            <Field label="Senha" htmlFor="senha">
              <Lock className="w-5 h-5 text-muted-foreground shrink-0" />
              <input
                id="senha"
                type="password"
                placeholder="••••••••"
                value={senha}
                onChange={(ev) => { setSenha(ev.target.value); setError(""); }}
                autoComplete={modo === "login" ? "current-password" : "new-password"}
                className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground"
              />
            </Field>
          )}

          {modo === "login" && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => { setModo("esqueci"); setError(""); setInfo(""); }}
                className="text-sm text-primary font-semibold hover:underline"
              >
                Esqueci minha senha
              </button>
            </div>
          )}

          {error && <p className="text-sm text-destructive font-medium" role="alert">{error}</p>}
          {info && <p className="text-sm text-primary font-medium" role="status">{info}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold py-4 rounded-xl transition-colors disabled:opacity-60"
          >
            {labelBotao}
          </button>

          <div className="flex items-center gap-3 my-2">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">ou</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          {modo === "esqueci" ? (
            <button
              type="button"
              onClick={() => { setModo("login"); setError(""); setInfo(""); }}
              className="w-full border-2 border-primary text-primary font-bold py-3.5 rounded-xl hover:bg-primary/5 transition-colors"
            >
              Voltar ao login
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setModo(modo === "login" ? "cadastro" : "login");
                setError("");
                setInfo("");
              }}
              className="w-full border-2 border-primary text-primary font-bold py-3.5 rounded-xl hover:bg-primary/5 transition-colors"
            >
              {modo === "login" ? "Novo Cadastro" : "Já tenho conta"}
            </button>
          )}
        </form>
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
