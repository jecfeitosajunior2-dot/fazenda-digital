import { toast } from "@/hooks/use-toast";
import type { PersistOutcome } from "@/lib/persist-outcome";

/** Sucesso confirmado no servidor (ou operação local síncrona concluída). */
export function toastSuccessPersisted(title: string, description?: string) {
  toast({ title, description });
}

/** Item enfileirado na Dexie — ainda não está no servidor. */
export function toastQueuedOffline(description?: string) {
  toast({
    title: "Enviado para sincronização",
    description:
      description ?? "Será enviado ao servidor quando a conexão voltar.",
  });
}

export function toastFailure(message: string, title = "Não foi possível concluir") {
  toast({
    title,
    description: message,
    variant: "destructive",
  });
}

export function notifyPersistOutcome(
  outcome: PersistOutcome,
  options: { persistedTitle: string; persistedDescription?: string },
) {
  switch (outcome.status) {
    case "persisted":
      toastSuccessPersisted(options.persistedTitle, options.persistedDescription);
      break;
    case "queued":
      toastQueuedOffline();
      break;
    case "failed":
      toastFailure(outcome.message);
      break;
    case "skipped":
      break;
  }
}
