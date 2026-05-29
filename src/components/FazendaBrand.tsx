import { Link } from "react-router-dom";
import logoUrl from "@/assets/fazenda-logo.png";
import { cn } from "@/lib/utils";

interface FazendaBrandProps {
  /** Versão compacta para sidebar recolhida */
  compact?: boolean;
  className?: string;
}

export default function FazendaBrand({ compact = false, className }: FazendaBrandProps) {
  return (
    <Link
      to="/"
      className={cn(
        "flex items-center gap-3 min-w-0 rounded-lg outline-none ring-sidebar-ring focus-visible:ring-2",
        compact ? "justify-center px-1 py-2" : "px-1 py-1",
        className,
      )}
      aria-label="Fazenda Digital — início"
    >
      <span
        className={cn(
          "shrink-0 flex items-center justify-center rounded-lg bg-white shadow-sm ring-1 ring-white/20 overflow-hidden",
          compact ? "w-9 h-9" : "w-10 h-10",
        )}
      >
        <img
          src={logoUrl}
          alt=""
          className={cn("object-contain", compact ? "w-7 h-7" : "w-8 h-8")}
        />
      </span>

      {!compact && (
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold leading-tight tracking-tight text-white whitespace-nowrap">
            Fazenda{" "}
            <span className="text-gold">Digital</span>
          </span>
          <span className="block mt-0.5 text-[11px] font-medium leading-snug text-white/55 tracking-wide truncate">
            Gestão Pecuária Inteligente
          </span>
        </span>
      )}
    </Link>
  );
}
