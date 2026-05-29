import { HeartPulse } from "lucide-react";
import OperationalModule from "@/components/OperationalModule";

export default function Reproducao() {
  return (
    <OperationalModule
      config={{
        modulo: "reproducao",
        title: "Reprodução",
        subtitle: "Coberturas, prenhez e partos",
        icon: <HeartPulse className="w-6 h-6" />,
        actionLabel: "Novo evento reprodutivo",
        emptyTitle: "Nenhum evento reprodutivo",
        emptyMessage: "Registre coberturas, inseminações, diagnósticos e partos para acompanhar o ciclo das matrizes.",
        titlePlaceholder: "Matriz, touro ou procedimento *",
        statusOptions: ["Coberta", "Prenha", "Parida", "Vazia", "Acompanhar"],
        fields: [
          { key: "tipo", label: "Tipo", type: "select", options: ["Monta natural", "IA", "Diagnóstico", "Parto", "Aborto"] },
          { key: "previsao", label: "Previsão/retorno", type: "date" },
          { key: "responsavel", label: "Responsável" },
          { key: "cria", label: "Cria/brinco gerado" },
        ],
      }}
    />
  );
}
