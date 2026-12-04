-- Action Comms setup for Supabase.
-- Prerequisites: run the platform schema, Brazilian Friends profile migration,
-- and enforce_paid_access.sql first. This relies on
-- public.has_active_bia_subscription() from the existing platform.
-- Update the same administrator email in comms-realtime.js if ownership changes.
-- Storage cleanup worker:
--   1. Link and deploy:
--      supabase link --project-ref <project-ref>
--      supabase functions deploy action-comms-cleanup --no-verify-jwt
--   2. Set ACTION_COMMS_CLEANUP_SECRET on the function to a random secret:
--      supabase secrets set ACTION_COMMS_CLEANUP_SECRET="<random-secret>"
--   3. In Vault, create action_comms_cleanup_url with
--      https://<project-ref>.supabase.co/functions/v1/action-comms-cleanup
--      and action_comms_cleanup_secret with the same random secret.
-- The cleanup cron is only scheduled when both Vault secrets are present.

begin;

do $$
begin
  if to_regclass('public.brazilian_friends_users') is null then
    raise exception 'Run supabase/brazilian_friends.sql before Action Comms setup.';
  end if;
  if to_regprocedure('public.has_active_bia_subscription()') is null then
    raise exception 'Run supabase/enforce_paid_access.sql before Action Comms setup.';
  end if;
end
$$;

alter table public.brazilian_friends_users
  add column if not exists profile_city text,
  add column if not exists profile_state text;
grant select (profile_city, profile_state)
  on public.brazilian_friends_users to authenticated;

create or replace function public.is_action_comms_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = lower('andrejrcardoso93@gmail.com');
$$;
revoke all on function public.is_action_comms_admin() from public, anon;
grant execute on function public.is_action_comms_admin() to authenticated;

create table if not exists public.comms_channels (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(trim(name)) between 2 and 60),
  description text not null default '' check (char_length(description) <= 180),
  created_at timestamptz not null default now()
);

insert into public.comms_channels (slug, name, description)
values
  ('daily-check-in', '#daily-check-in', 'Quick daily voice check-in in English.'),
  ('beginners-zone', '#beginners-zone', 'A friendly place to practice the basics.'),
  ('roleplay-coffee', '#roleplay-coffee', 'Practice ordering and chatting at a cafe.'),
  ('pronunciation-help', '#pronunciation-help', 'Share a phrase and practice its pronunciation.')
on conflict (slug) do nothing;

create table if not exists public.comms_status (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'online' check (status in ('online', 'busy')),
  custom_bio varchar(60) not null default '',
  updated_at timestamptz not null default now(),
  constraint comms_status_bio_length check (char_length(custom_bio) <= 60)
);

create table if not exists public.comms_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  receiver_id uuid references auth.users(id) on delete cascade,
  channel_slug text references public.comms_channels(slug) on update cascade on delete cascade,
  audio_path text not null unique,
  duration_sec numeric(4, 2) not null check (duration_sec between 0.80 and 15.00),
  mime_type text not null default 'audio/webm' check (mime_type = 'audio/webm'),
  heard_at timestamptz,
  replay_expires_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz generated always as (created_at + interval '24 hours') stored,
  constraint comms_messages_one_destination check (
    (channel_slug is not null and receiver_id is null)
    or (channel_slug is null and receiver_id is not null and receiver_id <> sender_id)
  ),
  constraint comms_messages_owned_audio_path check (
    audio_path ~ (
      '^' || sender_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webm$'
    )
  )
);

alter table public.comms_messages
  drop constraint if exists comms_messages_owned_audio_path;
alter table public.comms_messages
  add constraint comms_messages_owned_audio_path check (
    audio_path ~ (
      '^' || sender_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webm$'
    )
  );

create index if not exists comms_messages_channel_recent_idx
  on public.comms_messages (channel_slug, created_at desc)
  where channel_slug is not null;
create index if not exists comms_messages_dm_recent_idx
  on public.comms_messages (sender_id, receiver_id, created_at desc)
  where receiver_id is not null;
create index if not exists comms_messages_receiver_recent_idx
  on public.comms_messages (receiver_id, created_at desc)
  where receiver_id is not null;
create index if not exists comms_messages_expiry_idx
  on public.comms_messages (expires_at);

create table if not exists public.comms_message_receipts (
  message_id uuid not null references public.comms_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  heard_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists public.comms_cleanup_queue (
  audio_path text primary key,
  owner_id uuid references auth.users(id) on delete set null,
  queued_at timestamptz not null default now()
);

alter table public.comms_cleanup_queue
  alter column owner_id drop not null;
alter table public.comms_cleanup_queue
  drop constraint if exists comms_cleanup_queue_owner_id_fkey;
alter table public.comms_cleanup_queue
  add constraint comms_cleanup_queue_owner_id_fkey
  foreign key (owner_id) references auth.users(id) on delete set null;

-- Deleted rows enqueue object paths for the server-side worker and connected clients.
create or replace function public.queue_action_comms_audio_cleanup()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  cleanup_owner uuid := coalesce(auth.uid(), old.receiver_id, old.sender_id);
begin
  insert into public.comms_cleanup_queue (audio_path, owner_id)
  values (old.audio_path, cleanup_owner)
  on conflict (audio_path) do nothing;
  return old;
end;
$$;
revoke all on function public.queue_action_comms_audio_cleanup() from public, anon, authenticated;

drop trigger if exists comms_messages_queue_audio_cleanup on public.comms_messages;
create trigger comms_messages_queue_audio_cleanup
  before delete on public.comms_messages
  for each row execute function public.queue_action_comms_audio_cleanup();

create or replace function public.can_access_action_comms_topic()
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  topic text := realtime.topic();
  topic_parts text[];
begin
  if auth.uid() is null or not public.has_active_bia_subscription() then
    return false;
  end if;

  if topic = 'action-comms:presence' then
    return true;
  end if;

  if topic = 'action-comms:inbox:' || auth.uid()::text then
    return true;
  end if;

  if topic like 'action-comms:channel:%' then
    return exists (
      select 1
      from public.comms_channels channel
      where channel.slug = substring(topic from length('action-comms:channel:') + 1)
    );
  end if;

  if topic like 'action-comms:dm:%' then
    topic_parts := string_to_array(topic, ':');
    if array_length(topic_parts, 1) <> 4
      or topic_parts[3] !~ '^[0-9a-fA-F-]{36}$'
      or topic_parts[4] !~ '^[0-9a-fA-F-]{36}$'
    then
      return false;
    end if;
    return auth.uid()::text in (topic_parts[3], topic_parts[4]);
  end if;

  return false;
end;
$$;
revoke all on function public.can_access_action_comms_topic() from public, anon;
grant execute on function public.can_access_action_comms_topic() to authenticated;

alter table public.comms_channels enable row level security;
alter table public.comms_status enable row level security;
alter table public.comms_messages enable row level security;
alter table public.comms_message_receipts enable row level security;
alter table public.comms_cleanup_queue enable row level security;

drop policy if exists comms_channels_read_active on public.comms_channels;
create policy comms_channels_read_active
  on public.comms_channels for select to authenticated
  using (public.has_active_bia_subscription());
drop policy if exists comms_channels_admin_insert on public.comms_channels;
create policy comms_channels_admin_insert
  on public.comms_channels for insert to authenticated
  with check (public.has_active_bia_subscription() and public.is_action_comms_admin());
drop policy if exists comms_channels_admin_update on public.comms_channels;
create policy comms_channels_admin_update
  on public.comms_channels for update to authenticated
  using (public.has_active_bia_subscription() and public.is_action_comms_admin())
  with check (public.has_active_bia_subscription() and public.is_action_comms_admin());
drop policy if exists comms_channels_admin_delete on public.comms_channels;
create policy comms_channels_admin_delete
  on public.comms_channels for delete to authenticated
  using (public.has_active_bia_subscription() and public.is_action_comms_admin());

drop policy if exists comms_status_read_active on public.comms_status;
create policy comms_status_read_active
  on public.comms_status for select to authenticated
  using (public.has_active_bia_subscription());
drop policy if exists comms_status_insert_own on public.comms_status;
create policy comms_status_insert_own
  on public.comms_status for insert to authenticated
  with check (public.has_active_bia_subscription() and user_id = auth.uid());
drop policy if exists comms_status_update_own on public.comms_status;
create policy comms_status_update_own
  on public.comms_status for update to authenticated
  using (public.has_active_bia_subscription() and user_id = auth.uid())
  with check (public.has_active_bia_subscription() and user_id = auth.uid());

drop policy if exists comms_messages_read_participant on public.comms_messages;
create policy comms_messages_read_participant
  on public.comms_messages for select to authenticated
  using (
    public.has_active_bia_subscription()
    and expires_at > now()
    and (
      sender_id = auth.uid()
      or (
        receiver_id = auth.uid()
        and (replay_expires_at is null or replay_expires_at > now())
      )
      or (channel_slug is not null and created_at > now() - interval '24 hours')
    )
  );
drop policy if exists comms_messages_insert_sender on public.comms_messages;
create policy comms_messages_insert_sender
  on public.comms_messages for insert to authenticated
  with check (
    public.has_active_bia_subscription()
    and sender_id = auth.uid()
    and audio_path like auth.uid()::text || '/%'
    and (
      (channel_slug is not null and receiver_id is null)
      or (channel_slug is null and receiver_id is not null and receiver_id <> auth.uid())
    )
  );
drop policy if exists comms_messages_update_heard on public.comms_messages;
create policy comms_messages_update_heard
  on public.comms_messages for update to authenticated
  using (
    public.has_active_bia_subscription()
    and (sender_id = auth.uid() or receiver_id = auth.uid() or channel_slug is not null)
  )
  with check (
    public.has_active_bia_subscription()
    and (sender_id = auth.uid() or receiver_id = auth.uid() or channel_slug is not null)
  );
drop policy if exists comms_messages_delete_participant on public.comms_messages;
create policy comms_messages_delete_participant
  on public.comms_messages for delete to authenticated
  using (
    public.has_active_bia_subscription()
    and (
      sender_id = auth.uid()
      or receiver_id = auth.uid()
      or (channel_slug is not null and created_at > now() - interval '24 hours')
    )
  );

create or replace function public.start_action_comms_private_replay(p_message_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  replay_deadline timestamptz;
begin
  if auth.uid() is null or not public.has_active_bia_subscription() then
    raise exception 'An active Action Comms session is required.';
  end if;

  update public.comms_messages
  set replay_expires_at = coalesce(replay_expires_at, now() + interval '5 minutes')
  where id = p_message_id
    and receiver_id = auth.uid()
    and channel_slug is null
    and expires_at > now()
  returning replay_expires_at into replay_deadline;

  if replay_deadline is null then
    raise exception 'This private message cannot start a replay window.';
  end if;
  return replay_deadline;
end;
$$;
revoke all on function public.start_action_comms_private_replay(uuid) from public, anon, authenticated;
grant execute on function public.start_action_comms_private_replay(uuid) to authenticated;

drop policy if exists comms_receipts_read_own on public.comms_message_receipts;
create policy comms_receipts_read_own
  on public.comms_message_receipts for select to authenticated
  using (public.has_active_bia_subscription() and user_id = auth.uid());
drop policy if exists comms_receipts_insert_own on public.comms_message_receipts;
create policy comms_receipts_insert_own
  on public.comms_message_receipts for insert to authenticated
  with check (
    public.has_active_bia_subscription()
    and user_id = auth.uid()
    and exists (
      select 1
      from public.comms_messages message
      where message.id = message_id
        and message.created_at > now() - interval '24 hours'
        and (
          message.channel_slug is not null
          or message.receiver_id = auth.uid()
          or message.sender_id = auth.uid()
        )
    )
  );

drop policy if exists comms_cleanup_queue_read_own on public.comms_cleanup_queue;
drop policy if exists comms_cleanup_queue_read_active on public.comms_cleanup_queue;
create policy comms_cleanup_queue_read_active
  on public.comms_cleanup_queue for select to authenticated
  using (public.has_active_bia_subscription() and owner_id = auth.uid());
drop policy if exists comms_cleanup_queue_delete_own on public.comms_cleanup_queue;
drop policy if exists comms_cleanup_queue_delete_active on public.comms_cleanup_queue;
create policy comms_cleanup_queue_delete_active
  on public.comms_cleanup_queue for delete to authenticated
  using (public.has_active_bia_subscription() and owner_id = auth.uid());

revoke all on public.comms_channels, public.comms_status, public.comms_messages,
  public.comms_message_receipts, public.comms_cleanup_queue
  from public, anon, authenticated;
grant select, insert, update, delete on public.comms_channels to authenticated;
grant select, insert, update on public.comms_status to authenticated;
grant select, insert, delete on public.comms_messages to authenticated;
grant update (heard_at) on public.comms_messages to authenticated;
grant select, insert on public.comms_message_receipts to authenticated;
grant select, delete on public.comms_cleanup_queue to authenticated;
grant select, delete on public.comms_cleanup_queue to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'action-comms-audio',
  'action-comms-audio',
  false,
  2097152,
  array['audio/webm']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists action_comms_audio_upload_own on storage.objects;
create policy action_comms_audio_upload_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'action-comms-audio'
    and public.has_active_bia_subscription()
    and split_part(name, '/', 1) = auth.uid()::text
    and name ~ (
      '^' || auth.uid()::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webm$'
    )
  );
drop policy if exists action_comms_audio_read_participant on storage.objects;
create policy action_comms_audio_read_participant
  on storage.objects for select to authenticated
  using (
    bucket_id = 'action-comms-audio'
    and public.has_active_bia_subscription()
    and exists (
      select 1
      from public.comms_messages message
      where message.audio_path = name
        and message.expires_at > now()
        and (
          message.channel_slug is not null
          or message.replay_expires_at is null
          or message.replay_expires_at > now()
        )
        and (
          message.sender_id = auth.uid()
          or message.receiver_id = auth.uid()
          or message.channel_slug is not null
        )
    )
  );
drop policy if exists action_comms_audio_delete_participant on storage.objects;
create policy action_comms_audio_delete_participant
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'action-comms-audio'
    and public.has_active_bia_subscription()
    and (
      split_part(name, '/', 1) = auth.uid()::text
      or exists (
        select 1
        from public.comms_messages message
        where message.audio_path = name
          and message.channel_slug is null
          and message.receiver_id = auth.uid()
      )
      or exists (
        select 1
        from public.comms_cleanup_queue cleanup
        where cleanup.audio_path = name
          and cleanup.owner_id = auth.uid()
      )
    )
  );

alter table realtime.messages enable row level security;
drop policy if exists action_comms_private_topic_read on realtime.messages;
create policy action_comms_private_topic_read
  on realtime.messages for select to authenticated
  using (public.can_access_action_comms_topic());
drop policy if exists action_comms_private_topic_send on realtime.messages;
create policy action_comms_private_topic_send
  on realtime.messages for insert to authenticated
  with check (public.can_access_action_comms_topic());

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'comms_channels'
  ) then
    alter publication supabase_realtime add table public.comms_channels;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'comms_status'
  ) then
    alter publication supabase_realtime add table public.comms_status;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'comms_messages'
  ) then
    alter publication supabase_realtime add table public.comms_messages;
  end if;
end
$$;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
select cron.unschedule(jobid)
from cron.job
where jobname in ('action-comms-hourly-cleanup', 'action-comms-replay-cleanup');
select cron.schedule(
  'action-comms-hourly-cleanup',
  '0 * * * *',
  $job$
    delete from public.comms_messages
    where created_at <= now() - interval '24 hours';
  $job$
);
select cron.schedule(
  'action-comms-replay-cleanup',
  '* * * * *',
  $job$
    delete from public.comms_messages
    where channel_slug is null
      and replay_expires_at is not null
      and replay_expires_at <= now();
  $job$
);

do $worker$
declare
  worker_url text;
  worker_secret text;
begin
  select decrypted_secret into worker_url
  from vault.decrypted_secrets
  where name = 'action_comms_cleanup_url';
  select decrypted_secret into worker_secret
  from vault.decrypted_secrets
  where name = 'action_comms_cleanup_secret';

  if worker_url ~ '^https://[a-z0-9-]+\.supabase\.co/functions/v1/action-comms-cleanup$'
     and coalesce(length(worker_secret), 0) >= 32 then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'action-comms-storage-cleanup';

    perform cron.schedule(
      'action-comms-storage-cleanup',
      '* * * * *',
      $job$
        select net.http_post(
          url := (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'action_comms_cleanup_url'
          ),
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-action-comms-cleanup-secret', (
              select decrypted_secret
              from vault.decrypted_secrets
              where name = 'action_comms_cleanup_secret'
            )
          ),
          body := '{}'::jsonb,
          timeout_milliseconds := 120000
        );
      $job$
    );
  else
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'action-comms-storage-cleanup';
    raise notice 'Storage cleanup worker cron not scheduled. Configure both Action Comms Vault secrets and rerun this setup.';
  end if;
end
$worker$;

commit;
