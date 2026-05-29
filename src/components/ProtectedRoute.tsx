import { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth-context";
import { LoadingState } from "@/components/States";

/**
 * Guard de rota: bloqueia acesso a páginas protegidas até a sessão ser
 * resolvida. Se não autenticado, redireciona para /auth preservando o
 * destino original em `state.from` para retomar após o login.
 */
export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <main className="min-h-screen bg-background flex items-center justify-center">
        <LoadingState label="Carregando sua sessão..." />
      </main>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
