import { Fence } from "lucide-react";
import OperationalModule from "@/components/OperationalModule";

export default function CurralPage() {
  return (
    <OperationalModule
      config={{
        modulo: "curral",
        title: "Currais & Lotes",
        subtitle: "Organização do rebanho",
        icon: <Fence className="w-6 h-6" />,
        actionLabel: "Novo curral ou lote",
        emptyTitle: "Nenhum curral ou lote",
        emptyMessage: "Monte a divisão dos lotes por categoria, piquete, confinamento ou manejo.",
        titlePlaceholder: "Nome do curral/lote *",
        statusOptions: ["Ativo", "Em manejo", "Vazio", "Manutenção"],
        fields: [
          { key: "capacidade", label: "Capacidade", type: "number" },
          { key: "qtd", label: "Cabeças no lote", type: "number" },
          { key: "categoria", label: "Categoria", type: "select", options: ["Bezerros", "Garrotes", "Vacas", "Bois", "Novilhas", "Misto"] },
          { key: "area", label: "Área/piquete" },
        ],
      }}
    />
  );
}
