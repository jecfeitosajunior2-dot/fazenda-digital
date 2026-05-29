import { Link } from "react-router-dom";
import {
  Home, Beef, DollarSign, TrendingDown, Calculator, FileText,
  Sparkles, Scale, Settings, Shield, LogOut, ChevronRight, Fence,
  Syringe, HeartPulse, FileSignature, Radio, Bell, Warehouse,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import BottomNav from "@/components/BottomNav";
import FazendaSwitcher from "@/components/FazendaSwitcher";
import { CentroNotificacoes } from "@/components/CentroNotificacoes";
import { isRouteFeatureEnabled } from "@/config/features";

type Item = {
  to: string;
  icon: typeof Home;
  label: string;
  desc: string;
  color: "primary" | "success" | "danger" | "gold";
};

const ITEMS: readonly Item[] = [
  { to: "/avisos", icon: Bell, label: "Avisos da Fazenda", desc: "Alertas inteligentes sobre o rebanho", color: "gold" },
  { to: "/rfid/leitura", icon: Radio, label: "Leitura RFID no Pasto", desc: "Ler brincos com bastão Bluetooth", color: "primary" },
  { to: "/", icon: Home, label: "Dashboard", desc: "Visão geral da fazenda", color: "primary" },
  { to: "/rebanho", icon: Beef, label: "Rebanho", desc: "Gerenciar animais", color: "primary" },
  { to: "/curral", icon: Fence, label: "Currais & Lotes", desc: "Organização do rebanho", color: "primary" },
  { to: "/peso", icon: Scale, label: "Pesagens & GMD", desc: "Histórico de peso e ganho diário", color: "primary" },
  { to: "/sanitario", icon: Syringe, label: "Sanitário", desc: "Aplicações, carências e manejos", color: "success" },
  { to: "/reproducao", icon: HeartPulse, label: "Reprodução", desc: "Coberturas, prenhez e partos", color: "primary" },
  { to: "/gta", icon: FileSignature, label: "GTA", desc: "Guias de Trânsito Animal", color: "gold" },
  { to: "/vendas", icon: DollarSign, label: "Vendas", desc: "Registrar e acompanhar", color: "success" },
  { to: "/custos", icon: TrendingDown, label: "Custos", desc: "Lançamentos e categorias", color: "danger" },
  { to: "/estoque", icon: Warehouse, label: "Estoque", desc: "Fornecedores, produtos e compras", color: "gold" },
  { to: "/calculadora", icon: Calculator, label: "Calculadora", desc: "Arrobas, valor e lucro", color: "primary" },
  { to: "/relatorios", icon: FileText, label: "Relatórios", desc: "Indicadores consolidados", color: "primary" },
  { to: "/curral-ia", icon: Sparkles, label: "Curral IA", desc: "Contar animais por foto", color: "gold" },
  { to: "/peso-ia", icon: Scale, label: "Peso IA", desc: "Estimar peso por foto", color: "gold" },
  { to: "/admin", icon: Shield, label: "Administração", desc: "Assinaturas, usuários e operação", color: "gold" },
  { to: "/configuracoes", icon: Settings, label: "Configurações", desc: "Perfil e fazenda", color: "primary" },
];

const COLORS: Record<string, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  danger: "bg-danger/10 text-danger",
  gold: "bg-gold/10 text-gold",
};

export default function MenuPage() {
  const { usuario, logout } = useAuth();

  async function handleLogout() {
    // Logout robusto: não trava esperando rede. Tenta signOut com timeout curto,
    // limpa storage local e força redirect.
    const cleanup = async () => {
      try {
        // Apaga todos os tokens do Supabase armazenados localmente
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith("sb-") || k.includes("supabase")) {
            localStorage.removeItem(k);
          }
        });
        sessionStorage.clear();
      } catch { /* ignore */ }
      try {
        if ("serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch { /* ignore */ }
    };

    try {
      // Não espera mais que 1.5s pelo signOut remoto — se falhar, limpa local mesmo assim
      await Promise.race([
        logout(),
        new Promise((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch { /* ignore */ }

    await cleanup();
    window.location.replace("/auth");
  }

  return (
    <main className="min-h-screen bg-background pb-24">
      <header
        className="px-6 pt-10 pb-8 sm:px-10"
        style={{ background: "var(--gradient-primary)" }}
      >
        <div className="max-w-3xl mx-auto text-primary-foreground">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center text-3xl font-extrabold">
              {(usuario?.nome ?? "?").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs opacity-80">Bem-vindo</p>
              <p className="text-2xl font-extrabold truncate">{usuario?.nome ?? "Produtor"}</p>
              <p className="text-sm opacity-80 truncate">{usuario?.email}</p>
            </div>
            <div className="text-white [&_button]:text-white [&_button:hover]:bg-white/10">
              <CentroNotificacoes />
            </div>
          </div>

          <div className="mt-5">
            <p className="text-xs opacity-80 mb-1.5">Fazenda ativa</p>
            <FazendaSwitcher variant="onDark" />
          </div>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 sm:px-8 pt-4 space-y-3">
        <ul className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden divide-y divide-border">
          {ITEMS.filter(({ to }) => isRouteFeatureEnabled(to)).map(({ to, icon: Icon, label, desc, color }) => {
            return (
              <li key={to}>
                <Link
                  to={to}
                  className="flex items-center gap-3 p-4 hover:bg-muted/40 transition-colors"
                >
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${COLORS[color]}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-foreground">{label}</p>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{desc}</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground" />
                </Link>
              </li>
            );
          })}

        </ul>

        <button
          onClick={handleLogout}
          className="w-full mt-4 h-12 rounded-2xl border border-danger/30 bg-danger/5 text-danger font-bold hover:bg-danger/10 transition-colors flex items-center justify-center gap-2"
        >
          <LogOut className="w-5 h-5" /> Sair da conta
        </button>

        <p className="text-center text-xs text-muted-foreground pt-4">
          Fazenda Digital · v1.0
        </p>
      </div>

      <BottomNav />
    </main>
  );
}
