import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { isNative } from './platform';

/**
 * Tira foto usando a câmera do celular (no app nativo) ou abre o seletor
 * de arquivos do navegador (na web). Retorna SEMPRE o formato `{ base64,
 * mimeType }` — pronto para mandar para a IA ou subir no Storage.
 */
export interface FotoCapturada {
  base64: string;     // sem prefixo data:
  mimeType: string;   // ex: image/jpeg
  largura?: number;
  altura?: number;
}

export async function tirarFoto(opts?: {
  origem?: 'camera' | 'galeria' | 'escolher';
  qualidade?: number;
}): Promise<FotoCapturada | null> {
  const qualidade = opts?.qualidade ?? 80;

  if (isNative()) {
    const sourceMap = {
      camera: CameraSource.Camera,
      galeria: CameraSource.Photos,
      escolher: CameraSource.Prompt,
    };
    const photo = await Camera.getPhoto({
      quality: qualidade,
      allowEditing: false,
      resultType: CameraResultType.Base64,
      source: sourceMap[opts?.origem ?? 'escolher'],
    });
    if (!photo.base64String) return null;
    return {
      base64: photo.base64String,
      mimeType: `image/${photo.format ?? 'jpeg'}`,
    };
  }

  // Fallback web: input file
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    if (opts?.origem === 'camera') input.capture = 'environment';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1] ?? '';
        resolve({ base64, mimeType: file.type || 'image/jpeg' });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    };
    input.click();
  });
}

export async function pedirPermissaoCamera(): Promise<boolean> {
  if (!isNative()) return true;
  const status = await Camera.checkPermissions();
  if (status.camera === 'granted') return true;
  const req = await Camera.requestPermissions({ permissions: ['camera'] });
  return req.camera === 'granted';
}
