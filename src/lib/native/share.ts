import { Share } from '@capacitor/share';
import { isNative } from './platform';

/**
 * Compartilhamento nativo (folha de share do iOS/Android) com fallback
 * para Web Share API ou cópia para área de transferência.
 *
 * Use para: exportar relatórios PDF/CSV, compartilhar GTA, mandar
 * resultado de pesagem para o WhatsApp do parceiro etc.
 */
export interface CompartilharOpts {
  titulo?: string;
  texto?: string;
  url?: string;
  arquivos?: string[]; // file:// no nativo
  dialogTitle?: string;
}

export async function compartilhar(opts: CompartilharOpts): Promise<boolean> {
  if (isNative()) {
    try {
      await Share.share({
        title: opts.titulo,
        text: opts.texto,
        url: opts.url,
        files: opts.arquivos,
        dialogTitle: opts.dialogTitle ?? 'Compartilhar',
      });
      return true;
    } catch {
      return false;
    }
  }

  // Web: tenta Web Share API
  if (typeof navigator !== 'undefined' && 'share' in navigator) {
    try {
      await (navigator as Navigator & { share: (data: ShareData) => Promise<void> }).share({
        title: opts.titulo,
        text: opts.texto,
        url: opts.url,
      });
      return true;
    } catch {
      /* fallback abaixo */
    }
  }

  // Último recurso: copia URL para clipboard
  if (opts.url && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(opts.url);
      return true;
    } catch {
      return false;
    }
  }

  return false;
}
