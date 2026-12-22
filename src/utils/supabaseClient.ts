// Supabase Client Helper
// Reads environment variables safely configured in the hosting environment (Netlify / Server / Vite)
// Supports process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY and client-side fallbacks
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PartnerType, UserProfile } from '../types';
import { apiFetch, setApiAccessTokenProvider } from '../lib/api';

export interface StudentFeedbackTriage {
  category: 'access' | 'payment' | 'technical' | 'content' | 'suggestion' | 'other';
  categoryConfidence: number;
  priority: 'high' | 'normal' | 'low';
  priorityConfidence: number;
}

export interface StudentFeedbackRecord {
  id: string;
  auth_user_id: string;
  student_name: string;
  student_email: string;
  answers: {
    message?: string;
    platform?: string;
    improve?: string;
    expectations?: string;
    other?: string;
  };
  status: 'new' | 'reviewing' | 'answered';
  admin_reply: string | null;
  student_reply_seen_at: string | null;
  created_at: string;
  updated_at: string;
}

export const getSupabaseConfig = () => {
  let storedConfig: { url?: string; anonKey?: string; appUrl?: string } = {};
  try {
    if (typeof localStorage !== 'undefined') {
      storedConfig = JSON.parse(localStorage.getItem('bia_supabase_public_config') || '{}');
    }
  } catch {}

  const url =
    storedConfig.url ||
    (typeof process !== 'undefined' && process.env && process.env.SUPABASE_URL) ||
    (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.VITE_SUPABASE_URL) ||
    '';

  const anonKey =
    storedConfig.anonKey ||
    (typeof process !== 'undefined' && process.env && process.env.SUPABASE_ANON_KEY) ||
    (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.VITE_SUPABASE_ANON_KEY) ||
    '';

  const appUrl = storedConfig.appUrl ||
    (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.VITE_PUBLIC_APP_URL) ||
    '';

  return { url, anonKey, appUrl };
};

let cachedClient: SupabaseClient | null = null;
let cachedConfigKey = '';

export const getSupabaseClient = () => {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;
  const configKey = `${url}\n${anonKey}`;
  if (cachedClient && cachedConfigKey === configKey) return cachedClient;

  cachedConfigKey = configKey;
  cachedClient = createClient(url, anonKey, {
    // Session persistence + URL detection are required for the Google OAuth
    // redirect flow (signInWithGoogle) to resolve into a session on return.
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  return cachedClient;
};

const getAuthenticatedAccessToken = async () => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado.');
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error('Entre novamente para continuar.');
  return accessToken;
};

setApiAccessTokenProvider(async () => {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error) {
    console.warn('Could not retrieve the Supabase session for an API request:', error);
    return null;
  }
  return data.session?.access_token || null;
});

// Google OAuth creates a Supabase account for new identities and signs in
// existing identities. The server then creates or refreshes the app profile.
export const signInWithGoogle = async () => {
  const client = getSupabaseClient();
  if (!client) return { ok: false, reason: 'offline' as const };

  try {
    const redirectTo = new URL(import.meta.env.BASE_URL, window.location.origin).toString();
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo }
    });

    if (error) {
      console.warn('Supabase Google sign-in failed:', error);
      return { ok: false, reason: 'error' as const, message: error.message };
    }
    return { ok: true as const };
  } catch (error) {
    console.error('Supabase Google sign-in request failed:', error);
    return {
      ok: false,
      reason: 'error' as const,
      message: error instanceof Error ? error.message : 'Não foi possível conectar ao login do Google.'
    };
  }
};

export const registerAuthenticatedProfile = async (
  locationConsent: boolean,
  geolocation?: { country: string; regionName: string; city: string }
): Promise<UserProfile> => {
  const accessToken = await getAuthenticatedAccessToken();

  const response = await apiFetch('/api/auth/profile', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({
      locationConsent,
      ip_country: locationConsent ? geolocation?.country || null : null,
      ip_region: locationConsent ? geolocation?.regionName || null : null,
      ip_city: locationConsent ? geolocation?.city || null : null
    })
  });

  const result = await response.json();
  if (!response.ok || !result.profile) {
    throw new Error(result.error || 'Não foi possível salvar seu perfil de acesso.');
  }

  return result.profile as UserProfile;
};

export const registerGoogleProfile = registerAuthenticatedProfile;

export interface PartnerAccessRecord {
  email: string;
  partner_type: PartnerType;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlatformAccessStatus {
  partnerAccess: { active: boolean; type: PartnerType | null } | null;
  subscriptionStatus: UserProfile['status'] | null;
  subscriptionExpiresAt: string | null;
  platformAccessActive: boolean;
}

export const fetchMyPlatformAccess = async (): Promise<PlatformAccessStatus> => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch('/api/auth/access', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível verificar seu acesso à plataforma.');
  if (typeof result.platformAccessActive !== 'boolean') {
    throw new Error('O servidor retornou um status de acesso inválido.');
  }
  return result as PlatformAccessStatus;
};

export const fetchAdminPartnerAccess = async (): Promise<PartnerAccessRecord[]> => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch('/api/admin/partner-access', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível carregar os professores e alunos.');
  if (!Array.isArray(result.partners)) {
    throw new Error('O servidor retornou uma lista de parceiros inválida.');
  }
  return result.partners as PartnerAccessRecord[];
};

export const saveAdminPartnerAccess = async (email: string, partnerType: PartnerType) => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch('/api/admin/partner-access', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({ email, partner_type: partnerType })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.partner) {
    throw new Error(result.error || 'Não foi possível liberar o acesso deste parceiro.');
  }
  return result.partner as PartnerAccessRecord;
};

export const updateAdminPartnerAccess = async (
  email: string,
  update: { enabled: boolean } | { partner_type: PartnerType }
) => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch(`/api/admin/partner-access/${encodeURIComponent(email)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(update)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.partner) {
    throw new Error(result.error || 'Não foi possível atualizar o acesso deste parceiro.');
  }
  return result.partner as PartnerAccessRecord;
};

export const saveStudentOnboardingProfile = async (profile: {
  firstName: string;
  lastName: string;
  state: string;
  city: string;
  country: string;
  photoUrl: string | null;
}): Promise<UserProfile> => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch('/api/auth/profile/details', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(profile)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.profile) {
    throw new Error(result.error || 'Não foi possível salvar seu perfil.');
  }
  return result.profile as UserProfile;
};

export const removeCurrentDevicePrivatePushSubscription = async () => {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;

  try {
    const accessToken = await getAuthenticatedAccessToken();
    const response = await apiFetch('/api/friends/push-subscriptions', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify({ endpoint: subscription.endpoint })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Não foi possível desativar a inscrição push no servidor.');
  } finally {
    await subscription.unsubscribe();
    localStorage.removeItem('bia_friends_push_user_id');
  }
};

export const redeemAuthenticatedTrialCoupon = async (code: string) => {
  const accessToken = await getAuthenticatedAccessToken();

  const response = await apiFetch('/api/auth/redeem-coupon', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({ code })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Não foi possível validar o cupom.');
  return result as { ok: boolean; reason?: string; coupon?: { code: string; days: number }; expires_at?: string };
};

export const activateAuthenticated48HourTrial = async () => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch('/api/auth/activate-trial', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível ativar o período gratuito.');
  if (typeof result.expires_at !== 'string') {
    throw new Error('O servidor não retornou a validade do período gratuito.');
  }
  return result as { ok: true; expires_at: string };
};

export const redeemGoogleTrialCoupon = redeemAuthenticatedTrialCoupon;

export const createTrialCoupon = async (coupon: {
  id: string;
  code: string;
  days: number;
  notes?: string;
  expiresAt?: string | null;
}) => {
  const accessToken = await getAuthenticatedAccessToken();

  const response = await apiFetch('/api/admin/trial-coupons', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({
      id: coupon.id,
      code: coupon.code,
      days: coupon.days,
      notes: coupon.notes || null,
      expires_at: coupon.expiresAt || null
    })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível criar o cupom compartilhado.');
  return result.coupon as Record<string, unknown>;
};

export const fetchTrialCoupons = async () => {
  const accessToken = await getAuthenticatedAccessToken();

  const response = await apiFetch('/api/admin/trial-coupons', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível carregar os cupons compartilhados.');
  return (result.coupons || []) as Record<string, unknown>[];
};

export const fetchAdminSubscribers = async (): Promise<UserProfile[]> => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch('/api/admin/subscribers', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível carregar os assinantes.');
  if (!Array.isArray(result.subscribers)) {
    throw new Error('O servidor retornou uma lista de assinantes inválida.');
  }
  return result.subscribers as UserProfile[];
};

export interface AdminPaymentIntent {
  payment_id: string;
  email: string;
  amount_cents: number;
  status: 'active' | 'pending';
  created_at: string;
  updated_at: string;
}

export const fetchAdminPaymentIntents = async (): Promise<AdminPaymentIntent[]> => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch('/api/admin/payment-intents', {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível carregar os pagamentos da AbacatePay.');
  if (!Array.isArray(result.payments)) {
    throw new Error('O servidor retornou uma lista de pagamentos inválida.');
  }
  return result.payments as AdminPaymentIntent[];
};

export const updateAdminSubscriberSubscription = async (
  userId: string,
  update: { days: number } | { status: 'active' | 'pending' | 'expired' }
): Promise<{ status: UserProfile['status']; data_expiracao: string | null }> => {
  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch(`/api/admin/subscribers/${encodeURIComponent(userId)}/subscription`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(update)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível atualizar a assinatura.');
  if (
    !result.subscription ||
    !['active', 'pending', 'expired'].includes(result.subscription.status)
  ) {
    throw new Error('O servidor retornou um status de assinatura inválido.');
  }
  return {
    status: result.subscription.status,
    data_expiracao: typeof result.subscription.data_expiracao === 'string'
      ? result.subscription.data_expiracao
      : null
  };
};

export const deleteTrialCoupon = async (id: string) => {
  const accessToken = await getAuthenticatedAccessToken();

  const response = await apiFetch(`/api/admin/trial-coupons/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível excluir o cupom.');
};

export const deleteExpiredBrazilianFriendMessages = async () => {
  const client = getSupabaseClient();
  if (!client) return { ok: false, deleted: 0 };

  try {
    const { data, error } = await client.rpc('cleanup_expired_brazilian_friend_messages_count');

    if (error) throw error;
    return { ok: true, deleted: Number(data) || 0 };
  } catch (error) {
    console.warn('Expired Brazilian Friends messages cleanup failed:', error);
    return { ok: false, deleted: 0 };
  }
};

export const syncUserProfileToSupabase = async (profile: UserProfile) => {
  const client = getSupabaseClient();
  if (!client || !profile?.email) return null;

  try {
    const { data, error } = await client
      .from('profiles')
      .upsert({
        id: profile.id,
        email: profile.email.toLowerCase(),
        full_name: profile.full_name || profile.email.split('@')[0],
        role: profile.role,
        status: profile.status,
        data_expiracao: profile.data_expiracao || null,
        permissions: profile.permissions,
        ip_country: profile.ip_country || null,
        ip_region: profile.ip_region || null,
        ip_city: profile.ip_city || null,
        created_at: profile.created_at,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' })
      .select('id,email,full_name,role,status,data_expiracao,permissions,ip_country,ip_region,ip_city,created_at,updated_at');

    if (error) throw error;
    return data?.[0] ?? null;
  } catch (error) {
    console.warn('Supabase profile sync failed:', error);
    return null;
  }
};

export const syncSubscriptionToSupabase = async (email: string, status: string, expiresAt?: string | null) => {
  const client = getSupabaseClient();
  if (!client || !email) return null;

  try {
    const { data, error } = await client
      .from('bia_subscription_profiles')
      .upsert({
        email: email.toLowerCase(),
        status,
        subscription_expires_at: expiresAt || null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'email' })
      .select('email,status,subscription_expires_at,updated_at');

    if (error) throw error;
    return data?.[0] ?? null;
  } catch (error) {
    console.warn('Supabase subscription sync failed:', error);
    return null;
  }
};

export const getSubscriptionStatusFromSupabase = async (email: string) => {
  const client = getSupabaseClient();
  if (!client || !email) return null;

  try {
    const { data, error } = await client
      .from('bia_subscription_profiles')
      .select('status, subscription_expires_at, trial_started_at, last_payment_id')
      .ilike('email', email.trim().toLowerCase())
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data;
  } catch (error) {
    console.warn('Supabase subscription read failed:', error);
    return null;
  }
};

const storyApi = async (path: string, init: RequestInit = {}) => {
  const accessToken = await getAuthenticatedAccessToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await apiFetch(path, { ...init, headers });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Não foi possível concluir a operação.');
  return result;
};

// Só o link do post público no Instagram é guardado; o vídeo nunca passa pela plataforma.
// Quem publica como CEO/admin entra já em destaque; aluno entra como pendente (decidido no servidor).
export const saveStoryToSupabase = async (story: {
  title: string;
  category: string;
  promptUsed: string;
  instagramUrl: string;
  instagramHandle?: string;
  studentName?: string;
}) => {
  const result = await storyApi('/api/stories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(story)
  });
  return mapStoryRow(result.story);
};

export const updateStoryStatusInSupabase = async (id: string, status: 'approved' | 'featured') => {
  await storyApi(`/api/stories/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
};

export const deleteStoryFromSupabase = async (id: string) => {
  await storyApi(`/api/stories/${encodeURIComponent(id)}`, { method: 'DELETE' });
};

const mapStoryRow = (story: any) => ({
  id: String(story.id),
  studentId: story.student_id,
  studentName: story.student_name,
  title: story.title,
  category: story.category,
  promptUsed: story.prompt_used,
  videoUrl: story.video_url,
  thumbnailUrl: story.thumbnail_url,
  createdAt: story.created_at,
  status: story.status,
  likesCount: Number(story.likes_count || 0),
  instagramHandle: story.instagram_handle || undefined
});

export const loadStoriesFromSupabase = async () => {
  try {
    const result = await storyApi('/api/stories');
    return ((result.stories || []) as any[]).map(mapStoryRow);
  } catch (error) {
    console.warn('Stories load failed:', error);
    return [];
  }
};

export const syncSharedContentToSupabase = async (contentKey: string, payload: unknown) => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para salvar o conteúdo compartilhado.');
  if (!contentKey) throw new Error('A chave do conteúdo compartilhado está vazia.');

  try {
    const { data, error } = await client
      .from('bia_shared_content')
      .upsert({ content_key: contentKey, payload, updated_at: new Date().toISOString() }, { onConflict: 'content_key' })
      .select('content_key,updated_at')
      .single();
    if (error) throw error;
    return data;
  } catch (error) {
    console.warn('Supabase shared content sync failed:', error);
    throw error;
  }
};

export const loadSharedContentFromSupabase = async <T>(contentKey: string): Promise<T | null> => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para carregar o conteúdo compartilhado.');
  if (!contentKey) throw new Error('A chave do conteúdo compartilhado está vazia.');

  try {
    const { data, error } = await client
      .from('bia_shared_content')
      .select('payload')
      .eq('content_key', contentKey)
      .maybeSingle();
    if (error) throw error;
    return (data?.payload as T) || null;
  } catch (error) {
    console.warn('Supabase shared content load failed:', error);
    throw error;
  }
};

export const loadSharedContentUpdatedAtFromSupabase = async (contentKey: string) => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para consultar o conteúdo compartilhado.');
  if (!contentKey) throw new Error('A chave do conteúdo compartilhado está vazia.');

  const { data, error } = await client
    .from('bia_shared_content')
    .select('updated_at')
    .eq('content_key', contentKey)
    .maybeSingle();
  if (error) {
    console.warn('Supabase shared content version check failed:', error);
    throw error;
  }
  return data?.updated_at ?? null;
};

export const syncStudentProgressToSupabase = async (userId: string, progress: {
  sessions: unknown;
  glossary: unknown;
  learnedWords: unknown;
}) => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para salvar o progresso.');
  if (!userId) throw new Error('O identificador do aluno está vazio.');

  try {
    const progressData = {
      sessions: progress.sessions,
      glossary: progress.glossary,
      learned_words: progress.learnedWords,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await client
      .from('bia_student_progress')
      .update(progressData)
      .eq('user_id', userId)
      .select('user_id,updated_at')
      .maybeSingle();
    if (error) throw error;
    if (data) return data;

    const { data: inserted, error: insertError } = await client
      .from('bia_student_progress')
      .insert({ user_id: userId, ...progressData })
      .select('user_id,updated_at')
      .single();
    if (insertError?.code === '23505') {
      const { data: updated, error: updateError } = await client
        .from('bia_student_progress')
        .update(progressData)
        .eq('user_id', userId)
        .select('user_id,updated_at')
        .single();
      if (updateError) throw updateError;
      return updated;
    }
    if (insertError) throw insertError;
    return inserted;
  } catch (error) {
    console.warn('Supabase student progress sync failed:', error);
    throw error;
  }
};

export const syncStudentPreferencesToSupabase = async (userId: string, preferences: unknown) => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para salvar as preferências.');
  if (!userId) throw new Error('O identificador do aluno está vazio.');

  try {
    const { data, error } = await client
      .from('bia_student_progress')
      .update({ preferences, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .select('user_id')
      .maybeSingle();
    if (error) throw error;
    if (data) return data;

    const { data: inserted, error: insertError } = await client
      .from('bia_student_progress')
      .insert({ user_id: userId, preferences })
      .select('user_id')
      .single();
    if (insertError?.code === '23505') {
      const { data: updated, error: updateError } = await client
        .from('bia_student_progress')
        .update({ preferences, updated_at: new Date().toISOString() })
        .eq('user_id', userId)
        .select('user_id')
        .single();
      if (updateError) throw updateError;
      return updated;
    }
    if (insertError) throw insertError;
    return inserted;
  } catch (error) {
    console.warn('Supabase student preferences sync failed:', error);
    throw error;
  }
};

export const loadStudentProgressFromSupabase = async (userId: string) => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para carregar o progresso.');
  if (!userId) throw new Error('O identificador do aluno está vazio.');

  try {
    const { data, error } = await client
      .from('bia_student_progress')
      .select('sessions, glossary, learned_words, preferences')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return data;
  } catch (error) {
    console.warn('Supabase student progress load failed:', error);
    throw error;
  }
};

export const submitStudentFeedback = async (feedback: {
  authUserId: string;
  studentName: string;
  studentEmail: string;
  answers: { message: string };
}) => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para enviar o feedback.');
  if (!feedback.authUserId) throw new Error('Não foi possível identificar a conta autenticada.');

  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (authData.user?.id !== feedback.authUserId) {
    throw new Error('Sua sessão expirou. Entre novamente para enviar o feedback.');
  }

  const { data, error } = await client
    .from('bia_student_feedback')
    .insert({
      auth_user_id: feedback.authUserId,
      student_name: feedback.studentName.trim(),
      student_email: feedback.studentEmail.trim().toLowerCase(),
      answers: feedback.answers,
    })
    .select('id, status, created_at')
    .single();

  if (error) {
    console.error('Student feedback submission failed:', error);
    throw error;
  }
  return data as Pick<StudentFeedbackRecord, 'id' | 'status' | 'created_at'>;
};

export const loadStudentFeedback = async (offset = 0, pageSize = 50) => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para carregar feedbacks.');

  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error('Entre novamente para ver os feedbacks.');

  const { data, error } = await client
    .from('bia_student_feedback')
    .select('id,answers,status,admin_reply,student_reply_seen_at,created_at')
    .eq('auth_user_id', authData.user.id)
    .order('created_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (error) {
    console.error('Student feedback history load failed:', error);
    throw error;
  }
  return (data || []) as Pick<StudentFeedbackRecord, 'id' | 'answers' | 'status' | 'admin_reply' | 'student_reply_seen_at' | 'created_at'>[];
};

export const loadUnreadStudentFeedbackReplyCount = async () => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para carregar as notificações.');

  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!authData.user) throw new Error('Entre novamente para ver as notificações.');

  const { count, error } = await client
    .from('bia_student_feedback')
    .select('id', { count: 'exact', head: true })
    .eq('auth_user_id', authData.user.id)
    .not('admin_reply', 'is', null)
    .is('student_reply_seen_at', null);

  if (error) {
    console.error('Unread student feedback reply count load failed:', error);
    throw error;
  }
  return count || 0;
};

export const markStudentFeedbackRepliesSeen = async (feedbackIds: string[]) => {
  if (feedbackIds.length === 0) return [];
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para atualizar as notificações.');

  const { data, error } = await client.rpc('mark_my_feedback_replies_seen', {
    p_feedback_ids: feedbackIds
  });
  if (error) {
    console.error('Student feedback notification acknowledgement failed:', error);
    throw error;
  }
  return (data || []) as string[];
};


export const loadAllStudentFeedback = async (offset = 0, pageSize = 50) => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para carregar feedbacks.');

  const { data, count, error } = await client
    .from('bia_student_feedback')
    .select('id,student_name,student_email,answers,status,admin_reply,created_at,updated_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (error) {
    console.error('Admin feedback list load failed:', error);
    throw error;
  }
  return {
    records: (data || []) as StudentFeedbackRecord[],
    totalCount: count || 0,
  };
};

export const loadPendingStudentFeedbackCounts = async () => {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não está configurado para carregar os totais de feedback.');

  const [pendingResult, newResult] = await Promise.all([
    client
      .from('bia_student_feedback')
      .select('id', { count: 'exact', head: true })
      .in('status', ['new', 'reviewing']),
    client
      .from('bia_student_feedback')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'new')
  ]);

  if (pendingResult.error) {
    console.error('Pending student feedback count load failed:', pendingResult.error);
    throw pendingResult.error;
  }
  if (newResult.error) {
    console.error('New student feedback count load failed:', newResult.error);
    throw newResult.error;
  }

  return {
    pendingCount: pendingResult.count || 0,
    newCount: newResult.count || 0
  };
};

export const updateStudentFeedback = async (
  id: string,
  update: Pick<StudentFeedbackRecord, 'status' | 'admin_reply'>
) => {
  if (!id) throw new Error('O identificador do feedback está vazio.');

  const accessToken = await getAuthenticatedAccessToken();
  const response = await apiFetch(`/api/admin/feedback/${encodeURIComponent(id)}/reply`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(update)
  });
  const result = await response.json().catch(() => ({})) as {
    feedback?: { id: string };
    error?: string;
  };
  if (!response.ok) throw new Error(result.error || 'Não foi possível atualizar o feedback.');
  return result.feedback;
};

export const classifyStudentFeedback = async (text: string): Promise<StudentFeedbackTriage> => {
  const response = await apiFetch('/api/admin/feedback/classify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.classification) {
    throw new Error(result.error || 'Não foi possível classificar este feedback.');
  }
  return result.classification as StudentFeedbackTriage;
};

export const findUserProfileByEmail = async (email: string) => {
  const client = getSupabaseClient();
  if (!client || !email) return null;

  try {
    const { data, error } = await client
      .from('profiles')
      .select('id,email,full_name,role,status,data_expiracao,permissions')
      .ilike('email', email.trim().toLowerCase())
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data;
  } catch (error) {
    console.warn('Supabase profile fetch failed:', error);
    return null;
  }
};

// Reads a coupon's live state from the shared database so single-use validation
// works across every device/browser, instead of only the local one.
export const fetchCouponFromSupabase = async (code: string) => {
  if (!code) return null;

  const response = await apiFetch(`/api/trial-coupons/${encodeURIComponent(code.trim().toUpperCase())}`);
  if (response.status === 404) return null;
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Falha ao validar cupom.');
  return result.coupon || null;
};

// Atomically marks a coupon as used ONLY if it is still unused, preventing the
// same code from being redeemed twice across different devices/sessions.
export const redeemCouponInSupabase = async (code: string, usedByEmail: string) => {
  const client = getSupabaseClient();
  if (!client || !code) return { ok: false, reason: 'offline' as const };

  try {
    const { data: sessionData } = await client.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (!accessToken || sessionData.session?.user.email?.trim().toLowerCase() !== usedByEmail.trim().toLowerCase()) {
      return { ok: false, reason: 'unauthenticated' as const };
    }
    const response = await apiFetch('/api/auth/redeem-coupon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ code: code.trim().toUpperCase() })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'Falha ao resgatar cupom.');
    if (!result.ok) return { ok: false, reason: result.reason || 'already_used' as const };
    return { ok: true, coupon: result.coupon };
  } catch (error) {
    console.warn('Authenticated trial coupon redeem failed:', error);
    return { ok: false, reason: 'error' as const };
  }
};

export const getMercadoPagoServerToken = () => {
  return (
    (typeof process !== 'undefined' && process.env && process.env.MERCADO_PAGO_TOKEN) ||
    (typeof process !== 'undefined' && process.env && process.env.MP_ACCESS_TOKEN) ||
    ''
  );
};

export const supabase = getSupabaseClient();
