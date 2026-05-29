import { CloudUpload } from "lucide-react";
import type { EntitySyncStatus } from "@/lib/local-store";
import { isLocalTempId } from "@/lib/idempotency";

type Props = {
  syncStatus?: EntitySyncStatus;
  id?: string;
};

/** Indicador compacto de item ainda não confirmado no servidor. */
export default function SyncPendingBadge({ syncStatus, id }: Props) {
  if (syncStatus !== "pending" && !(id && isLocalTempId(id))) return null;
  return (
    <span
      className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-200 text-[10px] font-bold inline-flex items-center gap-1"
      title="Aguardando envio ao servidor"
    >
      <CloudUpload className="w-3 h-3" />
      Enviando
    </span>
  );
}
