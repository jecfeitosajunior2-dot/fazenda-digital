import { useState } from "react";
import { Check, ChevronsUpDown, Loader2, MapPin } from "lucide-react";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import { useMinhasFazendas, useTrocarFazenda } from "@/hooks/useMinhasFazendas";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Props {
  /** Estilo claro (sobre gradient escuro) ou padrão (sobre fundo claro) */
  variant?: "onDark" | "onLight";
  className?: string;
}

export default function FazendaSwitcher({ variant = "onDark", className }: Props) {
  const [open, setOpen] = useState(false);
  const { data: atual } = useFazendaAtual();
  const { data: fazendas = [], isLoading } = useMinhasFazendas();
  const trocar = useTrocarFazenda();

  async function handlePick(id: string) {
    if (id === atual?.id) {
      setOpen(false);
      return;
    }
    try {
      await trocar.mutateAsync(id);
      toast.success("Fazenda alterada");
      setOpen(false);
    } catch (e: any) {
      toast.error("Não foi possível trocar de fazenda", {
        description: e?.message,
      });
    }
  }

  const triggerCls =
    variant === "onDark"
      ? "bg-white/10 hover:bg-white/20 text-primary-foreground border-white/20"
      : "bg-card hover:bg-muted text-foreground border-border";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        className={cn(
          "flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors w-full max-w-xs",
          triggerCls,
          className,
        )}
      >
        <MapPin className="w-4 h-4 shrink-0 opacity-80" />
        <span className="truncate flex-1 text-left">
          {atual?.nome ?? (isLoading ? "Carregando…" : "Selecionar fazenda")}
        </span>
        {trocar.isPending ? (
          <Loader2 className="w-4 h-4 animate-spin opacity-80" />
        ) : (
          <ChevronsUpDown className="w-4 h-4 opacity-70" />
        )}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 p-1 bg-popover border-border"
      >
        {fazendas.length === 0 ? (
          <p className="text-sm text-muted-foreground p-3">
            Nenhuma fazenda disponível.
          </p>
        ) : (
          <ul className="max-h-72 overflow-y-auto">
            {fazendas.map((f) => {
              const isActive = f.id === atual?.id;
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => handlePick(f.id)}
                    disabled={trocar.isPending}
                    className={cn(
                      "w-full flex items-start gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted/60 disabled:opacity-50",
                      isActive && "bg-primary/5",
                    )}
                  >
                    <Check
                      className={cn(
                        "w-4 h-4 mt-0.5 shrink-0",
                        isActive ? "text-primary" : "opacity-0",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-foreground truncate">
                        {f.nome}
                      </span>
                      <span className="block text-xs text-muted-foreground truncate">
                        {[f.municipio, f.uf].filter(Boolean).join(" / ") || "—"}
                        {" · "}
                        <span className="capitalize">{f.role}</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
