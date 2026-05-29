/**
 * Utilitários para baixar arquivos retornados pelo backend
 * em formato base64 (sem prefixo data:).
 */

export function base64ToBlob(base64: string, mimeType: string): Blob {
  // remove prefixo "data:...;base64," se vier completo
  const clean = base64.includes(",") ? base64.split(",")[1] : base64;
  const binary = atob(clean);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

export function downloadBase64File(
  base64: string,
  mimeType: string,
  filename: string,
) {
  const blob = base64ToBlob(base64, mimeType);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
