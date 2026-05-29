import { Loader2, AlertCircle, Inbox, RefreshCw } from "lucide-react";
import { ReactNode } from "react";

/* ============================================================
 * Estados padronizados para todas as telas que consomem o backend.
 * ============================================================ */

export function LoadingState({ label = "Carregando..." }: { label?: string }) {
  return (
    <div
      className="py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ErrorState({
  title = "Não foi possível carregar",
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="py-12 px-4 flex flex-col items-center justify-center text-center"
      role="alert"
    >
      <div className="w-16 h-16 rounded-2xl bg-danger/10 flex items-center justify-center mb-4">
        <AlertCircle className="w-8 h-8 text-danger" />
      </div>
      <h3 className="text-base font-bold text-foreground">{title}</h3>
      {message && (
        <p className="text-sm text-muted-foreground mt-1 max-w-sm">{message}</p>
      )}
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary-light transition-colors"
        >
          <RefreshCw className="w-4 h-4" /> Tentar novamente
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon?: ReactNode;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <div className="py-16 px-4 flex flex-col items-center text-center">
      <div className="w-20 h-20 rounded-2xl bg-muted flex items-center justify-center mb-4 text-muted-foreground/70">
        {icon ?? <Inbox className="w-10 h-10" />}
      </div>
      <p className="text-foreground font-bold">{title}</p>
      {message && <p className="text-sm text-muted-foreground mt-1 max-w-sm">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
