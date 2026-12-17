create table if not exists public.bia_partner_access (
  email text primary key,
  partner_type text not null check (partner_type in ('teacher', 'student')),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bia_partner_access enable row level security;
revoke all on public.bia_partner_access from anon, authenticated;
grant all on public.bia_partner_access to service_role;

create or replace function public.has_active_bia_subscription()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'andrejrcardoso93@gmail.com'
    or exists (
      select 1
      from public.bia_subscription_profiles subscription
      where subscription.user_id = auth.uid()::text
        and lower(subscription.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and subscription.status = 'active'
        and subscription.subscription_expires_at > now()
    )
    or exists (
      select 1
      from public.bia_partner_access partner
      where lower(partner.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and partner.enabled = true
    );
$$;

revoke all on function public.has_active_bia_subscription() from public, anon;
grant execute on function public.has_active_bia_subscription() to authenticated, service_role;
