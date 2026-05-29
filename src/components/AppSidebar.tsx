import { Link, useLocation } from "react-router-dom";
import {
  Home, Beef, DollarSign, TrendingDown, Calculator, FileText,
  Sparkles, Scale, Settings, Shield, Fence, Syringe, HeartPulse,
  FileSignature, Radio, Bell, Warehouse,
} from "lucide-react";
import FazendaBrand from "@/components/FazendaBrand";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { isRouteFeatureEnabled } from "@/config/features";

const NAV_ITEMS = [
  { to: "/avisos", icon: Bell, label: "Avisos da Fazenda" },
  { to: "/", icon: Home, label: "Dashboard" },
  { to: "/rebanho", icon: Beef, label: "Rebanho" },
  { to: "/curral", icon: Fence, label: "Currais & Lotes" },
  { to: "/peso", icon: Scale, label: "Pesagens & GMD" },
  { to: "/sanitario", icon: Syringe, label: "Sanitário" },
  { to: "/reproducao", icon: HeartPulse, label: "Reprodução" },
  { to: "/gta", icon: FileSignature, label: "GTA" },
  { to: "/vendas", icon: DollarSign, label: "Vendas" },
  { to: "/custos", icon: TrendingDown, label: "Custos" },
  { to: "/estoque", icon: Warehouse, label: "Estoque" },
  { to: "/calculadora", icon: Calculator, label: "Calculadora" },
  { to: "/relatorios", icon: FileText, label: "Relatórios" },
  { to: "/curral-ia", icon: Sparkles, label: "Curral IA" },
  { to: "/peso-ia", icon: Scale, label: "Peso IA" },
  { to: "/admin", icon: Shield, label: "Administração" },
  { to: "/configuracoes", icon: Settings, label: "Configurações" },
] as const;

function SidebarBrand() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <SidebarHeader className="px-3 pt-4 pb-3">
      <FazendaBrand compact={collapsed} />
    </SidebarHeader>
  );
}

export default function AppSidebar() {
  const { pathname } = useLocation();

  return (
    <Sidebar collapsible="icon" className="border-r border-white/10">
      <SidebarBrand />
      <SidebarSeparator className="bg-white/10" />

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-white/45 uppercase tracking-[0.14em] text-[10px] font-bold">
            Menu
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV_ITEMS.filter(({ to }) => isRouteFeatureEnabled(to)).map(({ to, icon: Icon, label }) => {
                const active = to === "/" ? pathname === "/" : pathname.startsWith(to);
                return (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton asChild isActive={active} tooltip={label}>
                      <Link to={to}>
                        <Icon />
                        <span>{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}
