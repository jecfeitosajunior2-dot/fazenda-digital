import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Configuração do Capacitor para empacotar o Fazenda Digital como app
 * nativo Android (.aab) e iOS (.ipa).
 *
 * appId precisa ser único nas lojas — usamos o id do projeto Lovable.
 *
 * O bloco `server.url` aponta para o sandbox Lovable durante o
 * desenvolvimento, permitindo HOT-RELOAD direto no celular: você muda o
 * código no Lovable e o app no aparelho recarrega automaticamente.
 *
 * Para gerar o build de PRODUÇÃO (que vai para Play Store / App Store),
 * REMOVA ou COMENTE o bloco `server` antes de rodar `npm run build` +
 * `npx cap sync` — caso contrário o app empacotado continuará apontando
 * para o sandbox.
 */
const config: CapacitorConfig = {
  appId: 'app.lovable.618d432b798a43d8bc83b7fa9441e0c0',
  appName: 'Fazenda Digital',
  webDir: 'dist',
  server: {
    url: 'https://618d432b-798a-43d8-bc83-b7fa9441e0c0.lovableproject.com?forceHideBadge=true',
    cleartext: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#1B4332',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#1B4332',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
  ios: {
    contentInset: 'always',
  },
  android: {
    backgroundColor: '#1B4332',
  },
};

export default config;
