import { PushNotifications, type Token, type PushNotificationSchema } from '@capacitor/push-notifications';
import { isNative } from './platform';
import { supabase } from '@/integrations/supabase/client';

/**
 * Inicializa push notifications no app nativo. Pede permissão, registra
 * o token no Supabase (tabela `device_tokens`) e configura listeners.
 *
 * Na web é no-op — usamos toast/alerta in-app.
 */
export async function inicializarPush(opts?: {
  onMensagem?: (notif: PushNotificationSchema) => void;
}): Promise<{ ok: boolean; motivo?: string }> {
  if (!isNative()) return { ok: false, motivo: 'web' };

  const perm = await PushNotifications.requestPermissions();
  if (perm.receive !== 'granted') {
    return { ok: false, motivo: 'permissao_negada' };
  }

  await PushNotifications.register();

  PushNotifications.addListener('registration', async (token: Token) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      // Persiste token; tabela device_tokens deve existir (criar na fase F2 push)
      await (supabase as unknown as {
        from: (t: string) => {
          upsert: (row: Record<string, unknown>) => Promise<unknown>;
        };
      })
        .from('device_tokens')
        .upsert({
          user_id: user.id,
          token: token.value,
          platform: navigator.userAgent.includes('Android') ? 'android' : 'ios',
        });
    } catch {
      /* sem tabela device_tokens ainda — ok */
    }
  });

  PushNotifications.addListener('registrationError', (err) => {
    console.error('Push registration error', err);
  });

  if (opts?.onMensagem) {
    PushNotifications.addListener('pushNotificationReceived', opts.onMensagem);
  }

  return { ok: true };
}
