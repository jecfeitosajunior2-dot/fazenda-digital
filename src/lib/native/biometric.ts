import {
  BiometricAuth,
  BiometryError,
  type CheckBiometryResult,
} from '@aparajita/capacitor-biometric-auth';
import { isNative } from './platform';

/**
 * Wrapper de biometria (Face ID / Touch ID / digital Android).
 * Usado para login rápido depois do primeiro login com senha.
 *
 * Retorna `true` se autenticou; `false` se cancelou ou falhou.
 */
export async function biometriaDisponivel(): Promise<boolean> {
  if (!isNative()) return false;
  const status: CheckBiometryResult = await BiometricAuth.checkBiometry();
  return status.isAvailable;
}

export async function autenticarBiometria(motivo = 'Confirme sua identidade'): Promise<boolean> {
  if (!isNative()) return true; // na web pula
  try {
    await BiometricAuth.authenticate({
      reason: motivo,
      cancelTitle: 'Cancelar',
      androidTitle: 'Fazenda Digital',
      androidSubtitle: motivo,
      androidConfirmationRequired: false,
    });
    return true;
  } catch (err) {
    if (err instanceof BiometryError) {
      console.warn('Biometria:', err.code, err.message);
    }
    return false;
  }
}
