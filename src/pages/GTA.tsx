import { FileSignature } from "lucide-react";
import OperationalModule from "@/components/OperationalModule";

export default function GTA() {
  return (
    <OperationalModule
      config={{
        modulo: "gta",
        title: "GTA",
        subtitle: "Guias de Trânsito Animal",
        icon: <FileSignature className="w-6 h-6" />,
        actionLabel: "Nova guia",
        emptyTitle: "Nenhuma GTA registrada",
        emptyMessage: "Cadastre guias emitidas, destino, validade e quantidade movimentada.",
        titlePlaceholder: "Número da GTA ou destino *",
        statusOptions: ["Emitida", "Em trânsito", "Concluída", "Vencida"],
        fields: [
          { key: "origem", label: "Origem" },
          { key: "destino", label: "Destino" },
          { key: "cabecas", label: "Cabeças", type: "number" },
          { key: "validade", label: "Validade", type: "date" },
        ],
      }}
    />
  );
}
