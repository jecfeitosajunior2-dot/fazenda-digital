/**
 * Utilitários de imagem para envio à IA.
 *
 *  - Valida tipo (image/*) e tamanho máximo.
 *  - Reduz dimensões e re-comprime como JPEG para economizar banda
 *    sem perda perceptível na análise visual.
 *  - Retorna base64 (sem prefixo data:) pronto para enviar ao backend.
 */

const MAX_BYTES = 8 * 1024 * 1024;   // 8 MB original
const MAX_DIM = 1280;                // px maior lado após resize
const JPEG_QUALITY = 0.82;

export interface PreparedImage {
  /** Data URL completo (data:image/jpeg;base64,...) — útil para preview */
  dataUrl: string;
  /** Apenas o base64, sem prefixo */
  base64: string;
  /** MIME type final (sempre image/jpeg após compressão) */
  mimeType: string;
  /** Tamanho final em bytes (aproximado a partir do base64) */
  bytes: number;
}

export class ImageError extends Error {}

export async function prepareImageForAI(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith("image/")) {
    throw new ImageError("Selecione um arquivo de imagem (JPG, PNG, etc).");
  }
  if (file.size > MAX_BYTES) {
    throw new ImageError(
      `Imagem muito grande (${(file.size / 1024 / 1024).toFixed(1)} MB). Máximo: 8 MB.`,
    );
  }

  const bitmap = await loadImage(file);
  const { width, height } = scaleToFit(bitmap.width, bitmap.height, MAX_DIM);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageError("Navegador não suporta processamento de imagem.");
  ctx.drawImage(bitmap, 0, 0, width, height);

  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  const base64 = dataUrl.split(",")[1] ?? "";
  const bytes = Math.floor((base64.length * 3) / 4);

  return { dataUrl, base64, mimeType: "image/jpeg", bytes };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ImageError("Não foi possível ler a imagem selecionada."));
    };
    img.src = url;
  });
}

function scaleToFit(w: number, h: number, max: number) {
  if (w <= max && h <= max) return { width: w, height: h };
  const ratio = w > h ? max / w : max / h;
  return { width: Math.round(w * ratio), height: Math.round(h * ratio) };
}
