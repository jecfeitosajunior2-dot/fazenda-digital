import { Shield } from "lucide-react";
import OperationalModule from "@/components/OperationalModule";

export default function Admin() {
  return (
    <OperationalModule
      config={{
        modulo: "admin",
        title: "Administração",
        subtitle: "Usuários, planos e operação",
        icon: <Shield className="w-6 h-6" />,
        actionLabel: "Nova ação administrativa",
        emptyTitle: "Nenhuma ação administrativa",
        emptyMessage: "Registre tarefas de implantação, cobrança, suporte e controle interno do app.",
        titlePlaceholder: "Ação ou usuário *",
        statusOptions: ["Pendente", "Em andamento", "Concluído", "Bloqueado"],
        fields: [
          { key: "responsavel", label: "Responsável" },
          { key: "prioridade", label: "Prioridade", type: "select", options: ["Baixa", "Média", "Alta", "Urgente"] },
          { key: "plano", label: "Plano/assinatura" },
          { key: "prazo", label: "Prazo", type: "date" },
        ],
      }}
    />
  );
}
