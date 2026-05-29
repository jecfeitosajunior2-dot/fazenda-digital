import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface AnimalPicker {
  id: string;
  brinco: string;
  categoria: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  animais: AnimalPicker[];
  animaisFiltrados: AnimalPicker[];
  pickerSet: Set<string>;
  setPickerSet: (next: Set<string>) => void;
  pickerBusca: string;
  setPickerBusca: (v: string) => void;
  onConfirm: () => void;
}

export default function BrincoPickerDialog({
  open,
  onOpenChange,
  animais,
  animaisFiltrados,
  pickerSet,
  setPickerSet,
  pickerBusca,
  setPickerBusca,
  onConfirm,
}: Props) {
  const todosFiltradosSelecionados =
    animaisFiltrados.length > 0 && animaisFiltrados.every((a) => pickerSet.has(a.id));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <div className="relative px-4 pt-5 pb-4 border-b border-border bg-gradient-to-br from-primary/[0.06] to-transparent">
          <DialogHeader>
            <DialogTitle className="text-xl font-extrabold">Selecionar rebanho</DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">
              <span className="font-bold text-primary">{pickerSet.size}</span> de {animais.length} animais
            </p>
          </DialogHeader>
          <div className="mt-3 h-2 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: animais.length ? `${(pickerSet.size / animais.length) * 100}%` : "0%" }}
            />
          </div>
        </div>

        <div className="p-3 border-b border-border bg-card">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              autoFocus
              className="form-input pl-10 h-11 rounded-xl"
              placeholder="Buscar brinco ou categoria..."
              value={pickerBusca}
              onChange={(e) => setPickerBusca(e.target.value)}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const next = new Set(pickerSet);
              if (todosFiltradosSelecionados) {
                for (const a of animaisFiltrados) next.delete(a.id);
              } else {
                for (const a of animaisFiltrados) next.add(a.id);
              }
              setPickerSet(next);
            }}
            className="mt-2 h-8 px-3 rounded-full bg-primary/10 text-primary text-xs font-extrabold hover:bg-primary/15 transition"
          >
            {todosFiltradosSelecionados ? "Limpar filtrados" : "Selecionar todos filtrados"}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2 min-h-[200px]">
          {animaisFiltrados.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-12">Nenhum animal encontrado</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {animaisFiltrados.map((a) => {
                const sel = pickerSet.has(a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      const next = new Set(pickerSet);
                      if (next.has(a.id)) next.delete(a.id);
                      else next.add(a.id);
                      setPickerSet(next);
                    }}
                    className={`rounded-xl p-3 text-left transition ring-1 ${
                      sel
                        ? "bg-primary/10 ring-primary/40 shadow-sm"
                        : "bg-card ring-border/60 hover:bg-muted/40"
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-extrabold mb-2 ${
                      sel ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                    }`}>
                      {sel ? "✓" : a.brinco.slice(0, 3)}
                    </div>
                    <p className="font-extrabold text-foreground truncate text-sm">{a.brinco}</p>
                    <p className="text-[10px] text-muted-foreground truncate mt-0.5">{a.categoria ?? "—"}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-3 border-t border-border flex gap-2 bg-card">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 h-11 rounded-xl bg-muted text-foreground font-bold hover:bg-muted/80 transition"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 h-11 rounded-xl bg-primary text-primary-foreground font-extrabold hover:bg-primary-light transition"
          >
            Confirmar ({pickerSet.size})
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
