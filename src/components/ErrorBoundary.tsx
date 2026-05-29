import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import { logger } from "@/lib/logger";

/**
 * Boundary global que captura qualquer erro de render React e mostra fallback
 * humano em vez de tela em branco. Em produção, envia o erro para console
 * (substituir por Sentry/LogRocket quando disponível).
 */
interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    logger.error("error_boundary_crash", {
      message: error.message,
      stack: error.stack,
      componentStack: info.componentStack,
    });
  }

  handleReload = () => {
    this.setState({ error: null });
    window.location.reload();
  };

  handleHome = () => {
    this.setState({ error: null });
    window.location.href = "/";
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    return (
      <main className="min-h-screen bg-background flex items-center justify-center px-4">
        <article className="max-w-md w-full bg-card border border-danger/30 rounded-2xl p-8 text-center shadow-lg">
          <div className="w-20 h-20 mx-auto rounded-2xl bg-danger/10 flex items-center justify-center mb-5">
            <AlertTriangle className="w-10 h-10 text-danger" />
          </div>

          <h1 className="text-xl font-extrabold text-foreground">
            Algo deu errado
          </h1>
          <p className="text-sm text-muted-foreground mt-2">
            Encontramos um problema inesperado. Você não perdeu seus dados —
            recarregue a página para continuar.
          </p>

          <details className="mt-4 text-left">
            <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
              Detalhes técnicos
            </summary>
            <pre className="mt-2 p-3 rounded-lg bg-muted text-[10px] text-foreground overflow-auto max-h-32">
              {error.message}
            </pre>
          </details>

          <div className="grid grid-cols-2 gap-3 mt-6">
            <button
              onClick={this.handleHome}
              className="h-11 rounded-xl border border-border text-foreground font-semibold hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-2"
            >
              <Home className="w-4 h-4" /> Início
            </button>
            <button
              onClick={this.handleReload}
              className="h-11 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary-light transition-colors flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Recarregar
            </button>
          </div>
        </article>
      </main>
    );
  }
}
