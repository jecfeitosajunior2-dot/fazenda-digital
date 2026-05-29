import OperationalModule from "@/components/OperationalModule";
import { Scale } from "lucide-react";

export default function PesoIA() {
  return (
    <OperationalModule
      config={{
        modulo: "peso-ia",
        title: "Peso IA",
        subtitle: "Estimativa e conferência de peso",
        icon: <Scale className="w-6 h-6" />,
        actionLabel: "Nova estimativa",
        emptyTitle: "Nenhuma estimativa registrada",
        emptyMessage: "Salve estimativas por foto ou conferência visual para comparar com a balança.",
        titlePlaceholder: "Animal ou lote estimado *",
        statusOptions: ["Estimado", "Conferido", "Ajustar", "Aprovado"],
        fields: [
          { key: "pesoEstimado", label: "Peso estimado (kg)", type: "number", required: true },
          { key: "pesoReal", label: "Peso real (kg)", type: "number" },
          { key: "foto", label: "Nome/referência da foto" },
          { key: "metodo", label: "Método", type: "select", options: ["Foto lateral", "Vídeo", "Avaliação visual", "Balança"] },
        ],
      }}
    />
  );
}
