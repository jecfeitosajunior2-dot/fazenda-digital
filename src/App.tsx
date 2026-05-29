import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/lib/auth-context";
import ProtectedRoute from "@/components/ProtectedRoute";
import FeatureRouteGuard from "@/components/FeatureRouteGuard";
import ErrorBoundary from "@/components/ErrorBoundary";
import OfflineBadge from "@/components/OfflineBadge";
import AppLayout from "@/components/AppLayout";
import { useAutoBackup } from "@/lib/local-backup";
import { useTactileFeedback } from "@/hooks/useTactileFeedback";
import { useSincronizarNotificacoes } from "@/hooks/useSincronizarNotificacoes";

import { useAuth } from "@/lib/auth-context";
import Dashboard from "./pages/Dashboard";
import Rebanho from "./pages/Rebanho";
import Vendas from "./pages/Vendas";
import Custos from "./pages/Custos";
import Calculadora from "./pages/Calculadora";
import Relatorios from "./pages/Relatorios";
import CurralIA from "./pages/CurralIA";
import PesoIA from "./pages/PesoIA";
import MenuPage from "./pages/Menu";
import Configuracoes from "./pages/Configuracoes";
import SyncPage from "./pages/Sync";
import Admin from "./pages/Admin";
import Splash from "./pages/Splash";
import OAuthCallback from "./pages/OAuthCallback";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Peso from "./pages/Peso";
import CurralPage from "./pages/Curral";
import Estoque from "./pages/Estoque";
import Sanitario from "./pages/Sanitario";
import Reproducao from "./pages/Reproducao";
import ManejoReprodutivo from "./pages/ManejoReprodutivo";
import GTA from "./pages/GTA";
import RfidLeitura from "./pages/RfidLeitura";
import RfidHistorico from "./pages/RfidHistorico";
import Avisos from "./pages/Avisos";
import NotFound from "./pages/NotFound";
import { toast } from "@/hooks/use-toast";
import { logger } from "@/lib/logger";
import { normalizeAppError } from "@/lib/app-error";

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      const normalized = normalizeAppError(error);
      logger.error("query_error", {
        queryKey: query.queryKey,
        kind: normalized.kind,
        technicalMessage: normalized.technicalMessage,
      });
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      const normalized = normalizeAppError(error);
      logger.error("mutation_error", {
        mutationKey: mutation.options.mutationKey,
        kind: normalized.kind,
        technicalMessage: normalized.technicalMessage,
      });
      toast({
        title: "Falha na operação",
        description: normalized.message,
        variant: "destructive",
      });
    },
  }),
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      networkMode: "offlineFirst",
      gcTime: 1000 * 60 * 60 * 24,
    },
  },
});

// Helper: rota protegida com guard de autenticação + feature flag.
const P = (el: JSX.Element) => (
  <ProtectedRoute>
    <FeatureRouteGuard>{el}</FeatureRouteGuard>
  </ProtectedRoute>
);

const PUBLIC_PATHS = ["/auth", "/auth/callback", "/reset-password", "/splash"];

function AppShell({ children }: { children: React.ReactNode }) {
  useAutoBackup();
  useTactileFeedback();
  useSincronizarNotificacoes();
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  const showLayout = isAuthenticated && !isPublic;

  return (
    <>
      {showLayout ? <AppLayout>{children}</AppLayout> : children}
      {isAuthenticated && <OfflineBadge />}
    </>
  );
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <AppShell>
            
            <Routes>
              {/* Públicas */}
              <Route path="/auth" element={<Auth />} />
              <Route path="/auth/callback" element={<OAuthCallback />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/splash" element={<Splash />} />

              {/* Protegidas */}
              <Route path="/" element={P(<Dashboard />)} />
              <Route path="/rebanho" element={P(<Rebanho />)} />
              <Route path="/vendas" element={P(<Vendas />)} />
              <Route path="/custos" element={P(<Custos />)} />
              <Route path="/calculadora" element={P(<Calculadora />)} />
              <Route path="/relatorios" element={P(<Relatorios />)} />
              <Route path="/curral-ia" element={P(<CurralIA />)} />
              <Route path="/peso-ia" element={P(<PesoIA />)} />
              <Route path="/menu" element={P(<MenuPage />)} />
              <Route path="/configuracoes" element={P(<Configuracoes />)} />
              <Route path="/sync" element={P(<SyncPage />)} />
              <Route path="/admin" element={P(<Admin />)} />
              <Route path="/peso" element={P(<Peso />)} />
              <Route path="/curral" element={P(<CurralPage />)} />
              <Route path="/estoque" element={P(<Estoque />)} />
              <Route path="/sanitario" element={P(<Sanitario />)} />
              <Route path="/reproducao" element={P(<Reproducao />)} />
              <Route path="/manejo-reprodutivo" element={P(<ManejoReprodutivo />)} />
              <Route path="/gta" element={P(<GTA />)} />
              <Route path="/rfid/leitura" element={P(<RfidLeitura />)} />
              <Route path="/rfid/historico" element={P(<RfidHistorico />)} />
              <Route path="/avisos" element={P(<Avisos />)} />

              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
            </AppShell>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
