import OperationalModule from "@/components/OperationalModule";
import { Beef } from "lucide-react";

export default function CurralIA() {
  return (
    <OperationalModule
      config={{
        modulo: "curral-ia",
        title: "Curral IA",
        subtitle: "Conferência de curral por foto",
        icon: <Beef className="w-6 h-6" />,
        actionLabel: "Nova contagem assistida",
        emptyTitle: "Nenhuma conferência registrada",
        emptyMessage: "Registre contagens de curral por foto ou conferência manual para validar lotes no campo.",
        titlePlaceholder: "Curral ou lote conferido *",
        statusOptions: ["Conferido", "Divergente", "Recontar", "Aprovado"],
        fields: [
          { key: "contagem", label: "Contagem observada", type: "number", required: true },
          { key: "esperado", label: "Esperado", type: "number" },
          { key: "foto", label: "Nome/referência da foto" },
          { key: "confianca", label: "Confiança (%)", type: "number" },
        ],
      }}
    />
  );
}
