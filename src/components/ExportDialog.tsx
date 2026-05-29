import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText, X } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { exportRegistrosCSV, exportRegistrosPDF } from "@/lib/export-registros";
import { useFazendaAtual } from "@/hooks/useFazendaAtual";
import type { OperationalField } from "@/components/OperationalModule";
import type { RegistroOperacionalLocal } from "@/lib/local-store";

type Periodo = "todos" | "7" | "30" | "90" | "personalizado";

export type ExportDialogProps = {
  open: boolean;
  onClose: () => void;
  modulo: string;
  titulo: string;
  registros: RegistroOperacionalLocal[];
  fields: OperationalField[];
  statusOptions: string[];
};

function diasAtras(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

export default function ExportDialog({
  open,
  onClose,
  modulo,
  titulo,
  registros,
  fields,
  statusOptions,
}: ExportDialogProps) {
  const { data: fazenda } = useFazendaAtual();
  const [periodo, setPeriodo] = useState<Periodo>("todos");
  const [dataInicio, setDataInicio] = useState<string>("");
  const [dataFim, setDataFim] = useState<string>(new Date().toISOString().slice(0, 10));
  const [statusSelecionados, setStatusSelecionados] = useState<string[]>([]);

  const filtrados = useMemo(() => {
    let inicio: string | null = null;
    let fim: string | null = null;
    if (periodo === "7") inicio = diasAtras(7);
    else if (periodo === "30") inicio = diasAtras(30);
    else if (periodo === "90") inicio = diasAtras(90);
    else if (periodo === "personalizado") {
      inicio = dataInicio || null;
      fim = dataFim || null;
    }

    return registros.filter((r) => {
      if (inicio && r.data < inicio) return false;
      if (fim && r.data > fim) return false;
      if (statusSelecionados.length > 0 && !statusSelecionados.includes(r.status ?? "")) return false;
      return true;
    });
  }, [registros, periodo, dataInicio, dataFim, statusSelecionados]);

  function toggleStatus(status: string) {
    setStatusSelecionados((curr) =>
      curr.includes(status) ? curr.filter((s) => s !== status) : [...curr, status],
    );
  }

  function handleExport(formato: "csv" | "pdf") {
    if (filtrados.length === 0) {
      toast({ title: "Nenhum registro com esses filtros" });
      return;
    }
    if (formato === "csv") exportRegistrosCSV(modulo, filtrados, fields);
    else exportRegistrosPDF(modulo, titulo, filtrados, fields, fazenda ?? null);
    toast({ title: `${formato.toUpperCase()} gerado · ${filtrados.length} registros` });
    onClose();
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-card rounded-2xl p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-lg text-foreground flex items-center gap-2">
            <Download className="w-5 h-5 text-primary" /> Exportar registros
          </h3>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-9 h-9 rounded-xl bg-muted text-muted-foreground flex items-center justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-bold text-foreground">Período</label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {([
              ["todos", "Todos"],
              ["7", "7 dias"],
              ["30", "30 dias"],
              ["90", "90 dias"],
              ["personalizado", "Custom"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriodo(key)}
                className={`h-10 rounded-xl text-sm font-bold border transition ${
                  periodo === key
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground border-border hover:border-primary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {periodo === "personalizado" && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="block text-xs text-muted-foreground">
                De
                <input type="date" className="form-input mt-1" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
              </label>
              <label className="block text-xs text-muted-foreground">
                Até
                <input type="date" className="form-input mt-1" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
              </label>
            </div>
          )}
        </div>

        {statusOptions.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-foreground">Status</label>
              {statusSelecionados.length > 0 && (
                <button type="button" onClick={() => setStatusSelecionados([])} className="text-xs text-primary font-bold">
                  Limpar
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {statusSelecionados.length === 0 ? "Todos os status" : `${statusSelecionados.length} selecionado(s)`}
            </p>
            <div className="flex flex-wrap gap-2">
              {statusOptions.map((status) => {
                const ativo = statusSelecionados.includes(status);
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => toggleStatus(status)}
                    className={`px-3 h-9 rounded-full text-xs font-bold border transition ${
                      ativo
                        ? "bg-gold text-primary border-gold"
                        : "bg-card text-foreground border-border hover:border-primary"
                    }`}
                  >
                    {status}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="rounded-xl bg-muted/40 p-3 text-sm text-foreground">
          <strong>{filtrados.length}</strong> de {registros.length} registros serão exportados.
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleExport("csv")}
            className="h-12 rounded-xl border border-border bg-card text-foreground font-bold flex items-center justify-center gap-2 hover:border-primary hover:text-primary transition"
          >
            <FileSpreadsheet className="w-4 h-4" /> CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport("pdf")}
            className="h-12 rounded-xl bg-primary text-primary-foreground font-bold flex items-center justify-center gap-2 hover:bg-primary-light transition"
          >
            <FileText className="w-4 h-4" /> PDF
          </button>
        </div>
      </div>
    </div>
  );
}
