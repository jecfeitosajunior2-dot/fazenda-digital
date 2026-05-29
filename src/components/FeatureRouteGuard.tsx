import { Navigate, useLocation } from "react-router-dom";
import { isRouteFeatureEnabled, UNDER_CONSTRUCTION_MESSAGE } from "@/config/features";
import { toast } from "@/hooks/use-toast";

/**
 * Bloqueia rotas de features desabilitadas (deep link / bookmark).
 * Redireciona para o menu sem apagar código das páginas.
 */
export default function FeatureRouteGuard({ children }: { children: React.ReactNode }) {
  const location = useLocation();

  if (!isRouteFeatureEnabled(location.pathname)) {
    toast({
      title: "Indisponível",
      description: UNDER_CONSTRUCTION_MESSAGE,
    });
    return <Navigate to="/menu" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
