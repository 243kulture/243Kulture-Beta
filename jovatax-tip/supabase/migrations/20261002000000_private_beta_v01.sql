-- Jovatax PRIVATE BETA V0.1 : 10 testeurs externes + 1 admin, états, slots, feedback

-- Config slots (idempotent)
insert into public.jovatax_app_config (key, value) values
  ('beta_slots', '{"max_testers": 10, "max_admins": 1}'::jsonb)
on conflict (key) do update set value = excluded.value;

-- Rôle + statut explicites sur les invitations
alter table public.jovatax_beta_invitations
  add column if not exists role text not null default 'tester'
    check (role in ('admin', 'tester'));

alter table public.jovatax_beta_invitations
  add column if not exists status text not null default 'INVITED'
    check (status in ('INVITED', 'ACTIVE', 'DISABLED'));

-- Backfill depuis colonnes historiques
update public.jovatax_beta_invitations
set status = case
  when revoked_at is not null then 'DISABLED'
  when redeemed_by is not null then 'ACTIVE'
  else 'INVITED'
end
where status = 'INVITED' and (revoked_at is not null or redeemed_by is not null);

-- Rôle sur les membres (copié à la redemption)
alter table public.jovatax_beta_members
  add column if not exists role text not null default 'tester'
    check (role in ('admin', 'tester'));

create index if not exists jovatax_beta_invitations_status_idx
  on public.jovatax_beta_invitations (status);
create index if not exists jovatax_beta_invitations_role_status_idx
  on public.jovatax_beta_invitations (role, status);

create or replace function public.jovatax_beta_slot_limits()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select value from public.jovatax_app_config where key = 'beta_slots'),
    '{"max_testers": 10, "max_admins": 1}'::jsonb
  );
$$;

-- Compteur de places : invitations non DISABLED + membres (ACTIVE compte via invitation)
create or replace function public.jovatax_beta_slot_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  lim jsonb := public.jovatax_beta_slot_limits();
  max_t int := coalesce((lim->>'max_testers')::int, 10);
  max_a int := coalesce((lim->>'max_admins')::int, 1);
  testers_used int;
  admins_used int;
begin
  select count(*)::int into testers_used
  from public.jovatax_beta_invitations
  where role = 'tester' and status in ('INVITED', 'ACTIVE');

  select count(*)::int into admins_used
  from public.jovatax_beta_invitations
  where role = 'admin' and status in ('INVITED', 'ACTIVE');

  return jsonb_build_object(
    'maxTesters', max_t,
    'maxAdmins', max_a,
    'testersUsed', testers_used,
    'adminsUsed', admins_used,
    'testersRemaining', greatest(max_t - testers_used, 0),
    'adminsRemaining', greatest(max_a - admins_used, 0),
    'externalCapacity', max_t,
    'totalCapacity', max_t + max_a
  );
end;
$$;

grant execute on function public.jovatax_beta_slot_counts() to authenticated;

create or replace function public.jovatax_beta_can_create_invitation(p_role text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c jsonb := public.jovatax_beta_slot_counts();
begin
  if p_role = 'admin' then
    return (c->>'adminsRemaining')::int > 0;
  end if;
  if p_role = 'tester' then
    return (c->>'testersRemaining')::int > 0;
  end if;
  return false;
end;
$$;

-- Empêche de dépasser 10 testeurs + 1 admin (INVITED/ACTIVE)
create or replace function public.jovatax_beta_invitations_enforce_slots()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  lim jsonb := public.jovatax_beta_slot_limits();
  max_t int := coalesce((lim->>'max_testers')::int, 10);
  max_a int := coalesce((lim->>'max_admins')::int, 1);
  used int;
begin
  if TG_OP = 'UPDATE' and NEW.status = OLD.status and NEW.role = OLD.role then
    return NEW;
  end if;

  if NEW.status not in ('INVITED', 'ACTIVE') then
    return NEW;
  end if;

  if NEW.role = 'tester' then
    select count(*)::int into used
    from public.jovatax_beta_invitations
    where role = 'tester' and status in ('INVITED', 'ACTIVE')
      and id is distinct from NEW.id;
    if used >= max_t then
      raise exception 'BETA_SLOTS_FULL: max % external testers', max_t;
    end if;
  elsif NEW.role = 'admin' then
    select count(*)::int into used
    from public.jovatax_beta_invitations
    where role = 'admin' and status in ('INVITED', 'ACTIVE')
      and id is distinct from NEW.id;
    if used >= max_a then
      raise exception 'BETA_ADMIN_SLOT_FULL: max % admin', max_a;
    end if;
  end if;

  return NEW;
end;
$$;

drop trigger if exists jovatax_beta_invitations_slots_trg on public.jovatax_beta_invitations;
create trigger jovatax_beta_invitations_slots_trg
  before insert or update of role, status on public.jovatax_beta_invitations
  for each row execute function public.jovatax_beta_invitations_enforce_slots();

-- Sync status ↔ revoked / redeemed (compat Edge + colonnes historiques)
create or replace function public.jovatax_beta_invitations_sync_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if NEW.revoked_at is not null then
    NEW.status := 'DISABLED';
  elsif NEW.redeemed_by is not null then
    NEW.status := 'ACTIVE';
  elsif NEW.status is null or NEW.status = '' then
    NEW.status := 'INVITED';
  end if;

  if NEW.status = 'DISABLED' and NEW.revoked_at is null then
    NEW.revoked_at := now();
  end if;

  return NEW;
end;
$$;

drop trigger if exists jovatax_beta_invitations_sync_status_trg on public.jovatax_beta_invitations;
create trigger jovatax_beta_invitations_sync_status_trg
  before insert or update on public.jovatax_beta_invitations
  for each row execute function public.jovatax_beta_invitations_sync_status();

-- Feedback testeurs (serveur) — owner (admin) lisible
create table if not exists public.jovatax_beta_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bug', 'suggestion', 'comprehension', 'missing_feature', 'other')),
  message text not null check (char_length(trim(message)) >= 3 and char_length(message) <= 4000),
  app_version text not null default '0.1',
  created_at timestamptz not null default now()
);

create index if not exists jovatax_beta_feedback_created_idx
  on public.jovatax_beta_feedback (created_at desc);
create index if not exists jovatax_beta_feedback_user_idx
  on public.jovatax_beta_feedback (user_id);

alter table public.jovatax_beta_feedback enable row level security;

create or replace function public.jovatax_is_beta_admin(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.jovatax_beta_members
    where user_id = p_uid and role = 'admin'
  );
$$;

revoke execute on function public.jovatax_is_beta_admin(uuid) from anon;
grant execute on function public.jovatax_is_beta_admin(uuid) to authenticated;

drop policy if exists jovatax_beta_feedback_insert on public.jovatax_beta_feedback;
create policy jovatax_beta_feedback_insert on public.jovatax_beta_feedback for insert
  with check (
    auth.uid() = user_id
    and public.jovatax_legal_compliant(auth.uid())
  );

drop policy if exists jovatax_beta_feedback_select on public.jovatax_beta_feedback;
create policy jovatax_beta_feedback_select on public.jovatax_beta_feedback for select
  using (
    auth.uid() = user_id
    or public.jovatax_is_beta_admin(auth.uid())
  );

-- Enrichir compliance_status avec slots + rôle
create or replace function public.jovatax_compliance_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_cgu text;
  v_privacy text;
  v_nda text;
  invite_req boolean;
  member_role text;
  slots jsonb;
begin
  if uid is null then
    return jsonb_build_object('authenticated', false);
  end if;
  select version into v_cgu from public.jovatax_legal_required_versions where doc_type = 'cgu';
  select version into v_privacy from public.jovatax_legal_required_versions where doc_type = 'privacy';
  select version into v_nda from public.jovatax_legal_required_versions where doc_type = 'beta_nda';
  invite_req := public.jovatax_beta_invite_required();
  select role into member_role from public.jovatax_beta_members where user_id = uid;
  slots := public.jovatax_beta_slot_counts();

  return jsonb_build_object(
    'needsCgu', not exists (select 1 from public.jovatax_legal_consents where user_id = uid and doc_type = 'cgu' and version = v_cgu),
    'needsPrivacy', not exists (select 1 from public.jovatax_legal_consents where user_id = uid and doc_type = 'privacy' and version = v_privacy),
    'needsNda', not exists (select 1 from public.jovatax_beta_consents where user_id = uid and consent_type = 'private_beta_nda' and version = v_nda and revoked_at is null),
    'betaMember', exists (select 1 from public.jovatax_beta_members where user_id = uid),
    'betaRole', member_role,
    'isBetaAdmin', coalesce(member_role = 'admin', false),
    'inviteRequired', invite_req,
    'slots', slots,
    'dataWriteAllowed', public.jovatax_legal_compliant(uid)
  );
end;
$$;

grant execute on function public.jovatax_compliance_status() to authenticated;

comment on table public.jovatax_beta_feedback is
  'Feedback PRIVATE BETA V0.1 — lisible par l''auteur et l''admin (owner).';
