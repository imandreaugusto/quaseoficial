begin;

alter table public.profiles
  add column if not exists trial_started_at timestamptz;

alter table public.bia_subscription_profiles
  add column if not exists trial_started_at timestamptz;

create or replace function public.activate_bia_48h_trial(p_user_id text, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_email text := lower(trim(p_email));
  target_profile public.profiles%rowtype;
  target_subscription public.bia_subscription_profiles%rowtype;
  trial_start timestamptz := now();
  trial_expiration timestamptz;
begin
  if nullif(trim(p_user_id), '') is null or nullif(normalized_email, '') is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid_account');
  end if;

  select * into target_profile
  from public.profiles
  where auth_user_id = p_user_id
    and lower(email) = normalized_email
  for update;

  if not found or target_profile.role = 'admin' then
    return jsonb_build_object('ok', false, 'reason', 'profile_not_found');
  end if;

  select * into target_subscription
  from public.bia_subscription_profiles
  where lower(email) = normalized_email
  for update;

  if target_profile.trial_started_at is not null
     or target_subscription.trial_started_at is not null
     or nullif(trim(target_profile.cupom_usado), '') is not null
     or exists (
       select 1
       from public.bia_trial_coupons
       where lower(used_by_email) = normalized_email
     ) then
    return jsonb_build_object('ok', false, 'reason', 'trial_already_used');
  end if;

  if target_subscription.last_payment_id is not null
     or exists (
       select 1
       from public.bia_payment_intents
       where lower(email) = normalized_email
         and status = 'active'
     ) then
    return jsonb_build_object('ok', false, 'reason', 'previous_payment');
  end if;

  if (target_profile.status = 'active' and target_profile.data_expiracao > trial_start)
     or (target_subscription.status = 'active' and target_subscription.subscription_expires_at > trial_start) then
    return jsonb_build_object('ok', false, 'reason', 'already_active');
  end if;

  trial_expiration := trial_start + interval '48 hours';

  update public.profiles
  set status = 'active',
      data_expiracao = trial_expiration,
      trial_started_at = trial_start,
      updated_at = trial_start
  where id = target_profile.id;

  insert into public.bia_subscription_profiles (
    email, user_id, status, subscription_expires_at, trial_started_at, updated_at
  )
  values (normalized_email, p_user_id, 'active', trial_expiration, trial_start, trial_start)
  on conflict (email) do update
    set user_id = excluded.user_id,
        status = 'active',
        subscription_expires_at = excluded.subscription_expires_at,
        trial_started_at = excluded.trial_started_at,
        updated_at = excluded.updated_at;

  return jsonb_build_object('ok', true, 'expires_at', trial_expiration);
end;
$$;

revoke all on function public.activate_bia_48h_trial(text, text) from public, anon, authenticated;
grant execute on function public.activate_bia_48h_trial(text, text) to service_role;

commit;
