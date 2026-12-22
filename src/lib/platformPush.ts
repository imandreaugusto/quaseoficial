import type { SupabaseClient } from '@supabase/supabase-js';

const enabledKey = (userId: string) => `bia_friends_push_enabled_${userId}`;
export const PLATFORM_PUSH_CHANGED = 'bia-platform-push-changed';

export const wasPlatformPushEnabled = (userId: string) => localStorage.getItem(enabledKey(userId)) === 'true';

export const shouldRestorePlatformPush = (userId: string, permission: NotificationPermission) =>
  permission === 'granted' && wasPlatformPushEnabled(userId);

export const rememberPlatformPush = (userId: string) => {
  localStorage.setItem(enabledKey(userId), 'true');
};

export const forgetPlatformPush = (userId: string) => {
  localStorage.removeItem(enabledKey(userId));
};

const decodeVapidPublicKey = (encodedKey: string) => {
  const base64 = encodedKey.replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
};

export const subscribePlatformPush = async (
  client: SupabaseClient,
  userId: string,
  publicKey: string,
  apiFetch: (path: string, init?: RequestInit) => Promise<Response>,
  signal?: AbortSignal
) => {
  const registration = await navigator.serviceWorker.register('/service-worker.js');
  if (signal?.aborted) return;
  const existing = await registration.pushManager.getSubscription();
  const subscription = existing || await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeVapidPublicKey(publicKey)
  });
  try {
    if (signal?.aborted) return;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session?.user.id !== userId) throw new Error('Sua sessão expirou. Entre novamente para ativar as notificações.');
    const response = await apiFetch('/api/friends/push-subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` },
      body: JSON.stringify(subscription.toJSON()),
      signal
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(result.error || 'Não foi possível ativar as notificações.');
    }
    if (signal?.aborted) return;
    localStorage.setItem('bia_friends_push_user_id', userId);
    rememberPlatformPush(userId);
  } catch (error) {
    if (!existing && !signal?.aborted) await subscription.unsubscribe();
    throw error;
  }
};
