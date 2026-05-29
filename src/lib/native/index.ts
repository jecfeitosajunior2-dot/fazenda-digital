/**
 * Pontos de entrada para integração nativa. Importe daqui em vez dos
 * arquivos individuais para manter os imports curtos:
 *
 *   import { tirarFoto, compartilhar, autenticarBiometria } from "@/lib/native";
 */
export * from './platform';
export * from './camera';
export * from './push';
export * from './biometric';
export * from './share';
