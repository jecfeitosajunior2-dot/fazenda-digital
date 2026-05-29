import { Capacitor } from '@capacitor/core';

/**
 * Helper único para detectar se estamos rodando dentro do app nativo
 * (Android/iOS via Capacitor) ou no navegador. Use em qualquer wrapper
 * para escolher entre API nativa e fallback web.
 */
export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export function getPlatform(): 'ios' | 'android' | 'web' {
  return Capacitor.getPlatform() as 'ios' | 'android' | 'web';
}
