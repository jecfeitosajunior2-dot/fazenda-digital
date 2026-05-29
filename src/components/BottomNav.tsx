import { LayoutDashboard, Coins, PiggyBank, PlusCircle } from "lucide-react";
import { HerdGridIcon } from "@/components/icons/CattleIcons";
import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

const items = [
  { to: "/", icon: LayoutDashboard, label: "Início" },
  { to: "/rebanho", icon: HerdGridIcon, label: "Rebanho" },
  { to: "/vendas", icon: Coins, label: "Vendas" },
  { to: "/relatorios", icon: PiggyBank, label: "Financeiro" },
  { to: "/menu", icon: PlusCircle, label: "Mais" },
];

export default function BottomNav() {
  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[hsl(140_50%_92%)] h-[64px] flex items-center justify-around pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_12px_rgba(27,67,50,0.06)]"
      aria-label="Navegação principal"
    >
      {items.map(({ to, icon: Icon, label }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          className={({ isActive }) =>
            cn(
              "flex flex-col items-center justify-center gap-0.5 min-w-[56px] min-h-[48px] px-2 py-1 relative transition-colors",
              isActive ? "text-[hsl(150_43%_22%)]" : "text-[hsl(140_30%_70%)] hover:text-[hsl(150_43%_22%)]",
            )
          }
        >
          {({ isActive }) => (
            <>
              <Icon className="w-6 h-6" strokeWidth={isActive ? 2.4 : 2} />
              <span className={cn("text-[11px] leading-none mt-0.5", isActive ? "font-bold" : "font-medium")}>
                {label}
              </span>
              {isActive && (
                <span
                  className="absolute -bottom-0.5 w-1 h-1 rounded-full"
                  style={{ background: "hsl(150 43% 22%)" }}
                />
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
