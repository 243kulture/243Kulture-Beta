-- =============================================================
-- 243Kulture — Community memory: prefs, avatar, What's New
-- Additive / idempotent. DO NOT APPLY to live without explicit GO.
-- Does not touch jovatax_* tables.
-- =============================================================

-- ---------- profiles: server-side prefs + avatar ----------
alter table if exists public.profiles
  add column if not exists avatar_url text;

alter table if exists public.profiles
  add column if not exists user_settings jsonb not null default '{}'::jsonb;

alter table if exists public.profiles
  add column if not exists whats_new_seen_version text;

comment on column public.profiles.user_settings is
  'Server prefs: theme, notification_prefs, community_prefs, display. Synced across devices.';
comment on column public.profiles.whats_new_seen_version is
  'Last What''s New catalog version the user dismissed.';

-- ---------- What's New catalog (optional server copy; client also ships catalog) ----------
create table if not exists public.whats_new_entries (
  id text primary key,
  version text not null,
  platform text not null default 'all'
    check (platform in ('all', 'web', 'android', 'ios')),
  title_fr text not null,
  body_fr text not null,
  title_en text,
  body_en text,
  audience text not null default 'all'
    check (audience in ('all', 'beta', 'creators')),
  published_at timestamptz not null default now(),
  sort_order integer not null default 0
);

alter table public.whats_new_entries enable row level security;

drop policy if exists "Authenticated read whats new" on public.whats_new_entries;
create policy "Authenticated read whats new"
  on public.whats_new_entries for select
  using (auth.role() = 'authenticated');

revoke insert, update, delete on table public.whats_new_entries from anon, authenticated;
grant select on table public.whats_new_entries to authenticated;

-- Seed (safe upsert)
insert into public.whats_new_entries (id, version, platform, title_fr, body_fr, title_en, body_en, audience, sort_order)
values
  ('wn-2026-11-memory', '2026.11.30', 'all',
   'Mémoire communautaire',
   'Ton profil, tes publications, abonnements et messages restent sur les serveurs — change d''appareil sans tout perdre.',
   'Community memory',
   'Your profile, posts, follows and messages stay on the servers — switch devices without starting over.',
   'all', 10),
  ('wn-2026-11-realtime', '2026.11.30', 'web',
   'Fil en direct (web)',
   'Publications, commentaires et réactions s''actualisent en temps réel quand tu es connecté.',
   'Live feed (web)',
   'Posts, comments and reactions refresh in realtime while you are online.',
   'all', 20),
  ('wn-2026-11-whatsnew', '2026.11.30', 'all',
   'Nouveautés',
   'Tu verras cet écran après une absence pour découvrir les évolutions — sans refaire l''inscription.',
   'What''s New',
   'After time away you will see this screen for product updates — without redoing signup.',
   'beta', 30)
on conflict (id) do update set
  title_fr = excluded.title_fr,
  body_fr = excluded.body_fr,
  title_en = excluded.title_en,
  body_en = excluded.body_en,
  sort_order = excluded.sort_order;

-- ---------- Avatars storage bucket ----------
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

drop policy if exists "Avatar images are publicly readable" on storage.objects;
create policy "Avatar images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Users upload own avatar" on storage.objects;
create policy "Users upload own avatar"
  on storage.objects for insert
  with check (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users update own avatar" on storage.objects;
create policy "Users update own avatar"
  on storage.objects for update
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users delete own avatar" on storage.objects;
create policy "Users delete own avatar"
  on storage.objects for delete
  using (
    bucket_id = 'avatars'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- ---------- Realtime publication (idempotent-ish; ignore errors if already added) ----------
-- Run manually if needed:
-- alter publication supabase_realtime add table public.posts;
-- alter publication supabase_realtime add table public.post_comments;
-- alter publication supabase_realtime add table public.post_reactions;
-- alter publication supabase_realtime add table public.post_reposts;
-- alter publication supabase_realtime add table public.user_follows;
-- alter publication supabase_realtime add table public.messages;
-- alter publication supabase_realtime add table public.notifications;
-- alter publication supabase_realtime add table public.profiles;

do $$
begin
  begin
    execute 'alter publication supabase_realtime add table public.posts';
  exception when duplicate_object then null; when undefined_object then null; when others then null;
  end;
  begin
    execute 'alter publication supabase_realtime add table public.post_comments';
  exception when duplicate_object then null; when undefined_object then null; when others then null;
  end;
  begin
    execute 'alter publication supabase_realtime add table public.post_reactions';
  exception when duplicate_object then null; when undefined_object then null; when others then null;
  end;
  begin
    execute 'alter publication supabase_realtime add table public.post_reposts';
  exception when duplicate_object then null; when undefined_object then null; when others then null;
  end;
  begin
    execute 'alter publication supabase_realtime add table public.user_follows';
  exception when duplicate_object then null; when undefined_object then null; when others then null;
  end;
  begin
    execute 'alter publication supabase_realtime add table public.messages';
  exception when duplicate_object then null; when undefined_object then null; when others then null;
  end;
  begin
    execute 'alter publication supabase_realtime add table public.notifications';
  exception when duplicate_object then null; when undefined_object then null; when others then null;
  end;
  begin
    execute 'alter publication supabase_realtime add table public.profiles';
  exception when duplicate_object then null; when undefined_object then null; when others then null;
  end;
end $$;

-- ---------- RPC: merge user_settings without wiping ----------
create or replace function public.merge_user_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next jsonb;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'Invalid patch';
  end if;

  update public.profiles
  set user_settings = coalesce(user_settings, '{}'::jsonb) || p_patch
  where id = auth.uid()
  returning user_settings into v_next;

  return coalesce(v_next, '{}'::jsonb);
end;
$$;

revoke all on function public.merge_user_settings(jsonb) from public, anon;
grant execute on function public.merge_user_settings(jsonb) to authenticated;

create or replace function public.mark_whats_new_seen(p_version text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  if p_version is null or length(trim(p_version)) = 0 then
    raise exception 'Invalid version';
  end if;
  update public.profiles
  set whats_new_seen_version = trim(p_version)
  where id = auth.uid();
end;
$$;

revoke all on function public.mark_whats_new_seen(text) from public, anon;
grant execute on function public.mark_whats_new_seen(text) to authenticated;
