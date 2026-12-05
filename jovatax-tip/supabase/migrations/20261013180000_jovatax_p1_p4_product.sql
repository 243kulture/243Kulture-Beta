-- JOVATAX P1–P4 product foundations
-- P3: selective accountant share + invite/revoke + access journal
-- P4: automation prefs + run history
-- Preserves beta gate, owner RLS, no auto-share on Pro+ alone.

-- ---------------------------------------------------------------------------
-- 1) Accountant grants: scopes, permissions, invite token, revoke
-- ---------------------------------------------------------------------------
alter table public.jovatax_accountant_grants
  add column if not exists invite_token text,
  add column if not exists invite_expires_at timestamptz,
  add column if not exists share_scopes jsonb not null default '{"invoices":false,"expenses":false,"documents":false,"reports":false}'::jsonb,
  add column if not exists permissions jsonb not null default '{"view":true,"download":false,"comment":false,"modify":false}'::jsonb,
  add column if not exists revoked_at timestamptz,
  add column if not exists accepted_at timestamptz,
  add column if not exists label text,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists jovatax_grants_invite_token_uq
  on public.jovatax_accountant_grants (invite_token)
  where invite_token is not null;

-- Client may update own grants (revoke / scope change) — never forge accountant_user_id to self
drop policy if exists jovatax_grants_client_update on public.jovatax_accountant_grants;
create policy jovatax_grants_client_update on public.jovatax_accountant_grants
  for update
  using (auth.uid() = client_user_id)
  with check (auth.uid() = client_user_id);

-- ---------------------------------------------------------------------------
-- 2) Selective share helper + replace broad accountant SELECT policies
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_accountant_has_scope(
  p_client_user_id uuid,
  p_scope text
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.jovatax_accountant_grants g
    where g.client_user_id = p_client_user_id
      and g.accountant_user_id = auth.uid()
      and g.status = 'active'
      and coalesce((g.share_scopes ->> p_scope)::boolean, false) = true
      and coalesce((g.permissions ->> 'view')::boolean, false) = true
  );
$$;

revoke all on function public.jovatax_accountant_has_scope(uuid, text) from public, anon;
grant execute on function public.jovatax_accountant_has_scope(uuid, text) to authenticated;

drop policy if exists jovatax_invoices_accountant_select on public.jovatax_invoices;
create policy jovatax_invoices_accountant_select on public.jovatax_invoices for select
  using (
    auth.uid() = user_id
    or public.jovatax_accountant_has_scope(jovatax_invoices.user_id, 'invoices')
  );

drop policy if exists jovatax_expenses_accountant_select on public.jovatax_expenses;
create policy jovatax_expenses_accountant_select on public.jovatax_expenses for select
  using (
    auth.uid() = user_id
    or public.jovatax_accountant_has_scope(jovatax_expenses.user_id, 'expenses')
  );

drop policy if exists jovatax_documents_accountant_select on public.jovatax_documents;
create policy jovatax_documents_accountant_select on public.jovatax_documents for select
  using (
    auth.uid() = user_id
    or public.jovatax_accountant_has_scope(jovatax_documents.user_id, 'documents')
  );

-- Reports metadata (if present) — accountant read only with reports scope
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'jovatax_reports'
  ) then
    execute $p$
      drop policy if exists jovatax_reports_accountant_select on public.jovatax_reports;
      create policy jovatax_reports_accountant_select on public.jovatax_reports for select
        using (
          auth.uid() = user_id
          or public.jovatax_accountant_has_scope(jovatax_reports.user_id, 'reports')
        );
    $p$;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3) Access / action journal
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_accountant_access_log (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.jovatax_accountant_grants (id) on delete cascade,
  actor_user_id uuid not null references auth.users (id) on delete cascade,
  client_user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  resource_type text,
  resource_id text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_accountant_access_log_grant_idx
  on public.jovatax_accountant_access_log (grant_id, created_at desc);
create index if not exists jovatax_accountant_access_log_client_idx
  on public.jovatax_accountant_access_log (client_user_id, created_at desc);

alter table public.jovatax_accountant_access_log enable row level security;

drop policy if exists jovatax_accountant_access_log_select on public.jovatax_accountant_access_log;
create policy jovatax_accountant_access_log_select on public.jovatax_accountant_access_log
  for select using (
    auth.uid() = client_user_id
    or auth.uid() = actor_user_id
  );

revoke all on public.jovatax_accountant_access_log from anon;
grant select on public.jovatax_accountant_access_log to authenticated;
-- inserts only via SECURITY DEFINER RPC

-- ---------------------------------------------------------------------------
-- 4) Accountant comments (comment permission; never invents data)
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_accountant_comments (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.jovatax_accountant_grants (id) on delete cascade,
  author_user_id uuid not null references auth.users (id) on delete cascade,
  client_user_id uuid not null references auth.users (id) on delete cascade,
  resource_type text not null default 'dossier',
  resource_id text,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_accountant_comments_grant_idx
  on public.jovatax_accountant_comments (grant_id, created_at desc);

alter table public.jovatax_accountant_comments enable row level security;

drop policy if exists jovatax_accountant_comments_select on public.jovatax_accountant_comments;
create policy jovatax_accountant_comments_select on public.jovatax_accountant_comments
  for select using (
    auth.uid() = client_user_id
    or auth.uid() = author_user_id
  );

revoke all on public.jovatax_accountant_comments from anon;
grant select on public.jovatax_accountant_comments to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Attention inbox items (accountant side)
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_accountant_inbox (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.jovatax_accountant_grants (id) on delete cascade,
  client_user_id uuid not null references auth.users (id) on delete cascade,
  accountant_user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('missing_doc', 'to_validate', 'deadline', 'client_note', 'anomaly')),
  title text not null,
  body text,
  status text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jovatax_accountant_inbox_acct_idx
  on public.jovatax_accountant_inbox (accountant_user_id, status, created_at desc);

alter table public.jovatax_accountant_inbox enable row level security;

drop policy if exists jovatax_accountant_inbox_select on public.jovatax_accountant_inbox;
create policy jovatax_accountant_inbox_select on public.jovatax_accountant_inbox
  for select using (
    auth.uid() = client_user_id
    or auth.uid() = accountant_user_id
  );

drop policy if exists jovatax_accountant_inbox_client_insert on public.jovatax_accountant_inbox;
create policy jovatax_accountant_inbox_client_insert on public.jovatax_accountant_inbox
  for insert with check (auth.uid() = client_user_id);

drop policy if exists jovatax_accountant_inbox_update on public.jovatax_accountant_inbox;
create policy jovatax_accountant_inbox_update on public.jovatax_accountant_inbox
  for update using (
    auth.uid() = client_user_id
    or auth.uid() = accountant_user_id
  )
  with check (
    auth.uid() = client_user_id
    or auth.uid() = accountant_user_id
  );

revoke all on public.jovatax_accountant_inbox from anon;
grant select, insert, update on public.jovatax_accountant_inbox to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Automation prefs + runs (P4)
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_automation_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default true,
  overdue_detection boolean not null default true,
  fiscal_deadline_alerts boolean not null default true,
  missing_docs_alerts boolean not null default true,
  payment_reminders boolean not null default false,
  anomaly_scan boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.jovatax_automation_prefs enable row level security;
drop policy if exists jovatax_automation_prefs_own on public.jovatax_automation_prefs;
create policy jovatax_automation_prefs_own on public.jovatax_automation_prefs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.jovatax_automation_prefs from anon;
grant select, insert, update, delete on public.jovatax_automation_prefs to authenticated;

create table if not exists public.jovatax_automation_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  status text not null check (status in ('ok', 'partial', 'blocked', 'failed', 'skipped')),
  auth_context jsonb not null default '{}'::jsonb,
  input_summary jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  error text,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_automation_runs_user_idx
  on public.jovatax_automation_runs (user_id, created_at desc);

alter table public.jovatax_automation_runs enable row level security;
drop policy if exists jovatax_automation_runs_own on public.jovatax_automation_runs;
create policy jovatax_automation_runs_own on public.jovatax_automation_runs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.jovatax_automation_runs from anon;
grant select, insert, update, delete on public.jovatax_automation_runs to authenticated;

-- Assistant action history (P2) — per-user, not a general DB tool for AI
create table if not exists public.jovatax_assistant_action_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  phase text not null,
  payload jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  confidence text,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_assistant_action_history_user_idx
  on public.jovatax_assistant_action_history (user_id, created_at desc);

alter table public.jovatax_assistant_action_history enable row level security;
drop policy if exists jovatax_assistant_action_history_own on public.jovatax_assistant_action_history;
create policy jovatax_assistant_action_history_own on public.jovatax_assistant_action_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.jovatax_assistant_action_history from anon;
grant select, insert on public.jovatax_assistant_action_history to authenticated;

-- ---------------------------------------------------------------------------
-- 7) RPCs — invite / accept / revoke / update share / log access / comment
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_invite_accountant(
  p_email text,
  p_scopes jsonb default '{"invoices":true,"expenses":true,"documents":false,"reports":false}'::jsonb,
  p_permissions jsonb default '{"view":true,"download":false,"comment":true,"modify":false}'::jsonb,
  p_label text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  token text;
  gid uuid;
  email_norm text;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if not public.jovatax_can_use_feature('accountant_exchange', uid) then
    raise exception 'plan_required_accountant_exchange';
  end if;
  email_norm := lower(trim(p_email));
  if email_norm is null or position('@' in email_norm) = 0 then
    raise exception 'invalid_email';
  end if;
  -- Explicit scopes required — never auto-share everything
  if p_scopes is null or p_scopes = '{}'::jsonb then
    raise exception 'scopes_required';
  end if;
  token := encode(gen_random_bytes(24), 'hex');
  insert into public.jovatax_accountant_grants (
    client_user_id, accountant_email, status, invite_token, invite_expires_at,
    share_scopes, permissions, label
  ) values (
    uid, email_norm, 'pending', token, now() + interval '7 days',
    coalesce(p_scopes, '{"invoices":false,"expenses":false,"documents":false,"reports":false}'::jsonb),
    coalesce(p_permissions, '{"view":true,"download":false,"comment":false,"modify":false}'::jsonb),
    p_label
  )
  returning id into gid;

  insert into public.jovatax_accountant_access_log (grant_id, actor_user_id, client_user_id, action, meta)
  values (gid, uid, uid, 'invite_created', jsonb_build_object('email', email_norm));

  return jsonb_build_object(
    'ok', true,
    'grant_id', gid,
    'invite_token', token,
    'status', 'pending',
    'expires_at', (now() + interval '7 days'),
    'message', 'Invitation créée. Transmets le jeton à ton comptable — aucun envoi e-mail automatique sans provider.'
  );
end;
$$;

create or replace function public.jovatax_accept_accountant_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row_g public.jovatax_accountant_grants%rowtype;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  select * into row_g
  from public.jovatax_accountant_grants
  where invite_token = p_token
  for update;
  if not found then
    raise exception 'invite_not_found';
  end if;
  if row_g.status = 'revoked' then
    raise exception 'invite_revoked';
  end if;
  if row_g.invite_expires_at is not null and row_g.invite_expires_at < now() then
    raise exception 'invite_expired';
  end if;
  if row_g.client_user_id = uid then
    raise exception 'cannot_accept_own_invite';
  end if;

  update public.jovatax_accountant_grants
  set accountant_user_id = uid,
      status = 'active',
      accepted_at = now(),
      invite_token = null,
      updated_at = now()
  where id = row_g.id;

  insert into public.jovatax_accountant_access_log (grant_id, actor_user_id, client_user_id, action, meta)
  values (row_g.id, uid, row_g.client_user_id, 'invite_accepted', '{}'::jsonb);

  return jsonb_build_object('ok', true, 'grant_id', row_g.id, 'status', 'active', 'client_user_id', row_g.client_user_id);
end;
$$;

create or replace function public.jovatax_revoke_accountant_grant(p_grant_id uuid, p_reason text default 'user_revoke')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row_g public.jovatax_accountant_grants%rowtype;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  select * into row_g from public.jovatax_accountant_grants where id = p_grant_id for update;
  if not found then
    raise exception 'grant_not_found';
  end if;
  if row_g.client_user_id <> uid then
    raise exception 'not_grant_owner';
  end if;
  update public.jovatax_accountant_grants
  set status = 'revoked',
      revoked_at = now(),
      invite_token = null,
      updated_at = now()
  where id = p_grant_id;

  insert into public.jovatax_accountant_access_log (grant_id, actor_user_id, client_user_id, action, meta)
  values (p_grant_id, uid, uid, 'grant_revoked', jsonb_build_object('reason', coalesce(p_reason, 'user_revoke')));

  return jsonb_build_object('ok', true, 'grant_id', p_grant_id, 'status', 'revoked');
end;
$$;

create or replace function public.jovatax_update_accountant_share(
  p_grant_id uuid,
  p_scopes jsonb,
  p_permissions jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row_g public.jovatax_accountant_grants%rowtype;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if not public.jovatax_can_use_feature('accountant_exchange', uid) then
    raise exception 'plan_required_accountant_exchange';
  end if;
  select * into row_g from public.jovatax_accountant_grants where id = p_grant_id for update;
  if not found or row_g.client_user_id <> uid then
    raise exception 'not_grant_owner';
  end if;
  if row_g.status = 'revoked' then
    raise exception 'grant_revoked';
  end if;
  update public.jovatax_accountant_grants
  set share_scopes = coalesce(p_scopes, share_scopes),
      permissions = coalesce(p_permissions, permissions),
      updated_at = now()
  where id = p_grant_id;

  insert into public.jovatax_accountant_access_log (grant_id, actor_user_id, client_user_id, action, meta)
  values (
    p_grant_id, uid, uid, 'share_updated',
    jsonb_build_object('scopes', coalesce(p_scopes, row_g.share_scopes), 'permissions', coalesce(p_permissions, row_g.permissions))
  );

  return jsonb_build_object('ok', true, 'grant_id', p_grant_id);
end;
$$;

create or replace function public.jovatax_log_accountant_access(
  p_grant_id uuid,
  p_action text,
  p_resource_type text default null,
  p_resource_id text default null,
  p_meta jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row_g public.jovatax_accountant_grants%rowtype;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  select * into row_g from public.jovatax_accountant_grants where id = p_grant_id;
  if not found then
    raise exception 'grant_not_found';
  end if;
  if row_g.status <> 'active' then
    raise exception 'grant_not_active';
  end if;
  if uid <> row_g.client_user_id and uid <> row_g.accountant_user_id then
    raise exception 'not_party_to_grant';
  end if;
  insert into public.jovatax_accountant_access_log (
    grant_id, actor_user_id, client_user_id, action, resource_type, resource_id, meta
  ) values (
    p_grant_id, uid, row_g.client_user_id, p_action, p_resource_type, p_resource_id, coalesce(p_meta, '{}'::jsonb)
  );
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.jovatax_accountant_add_comment(
  p_grant_id uuid,
  p_body text,
  p_resource_type text default 'dossier',
  p_resource_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row_g public.jovatax_accountant_grants%rowtype;
  cid uuid;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_body is null or length(trim(p_body)) < 1 then
    raise exception 'empty_comment';
  end if;
  select * into row_g from public.jovatax_accountant_grants where id = p_grant_id;
  if not found or row_g.status <> 'active' then
    raise exception 'grant_not_active';
  end if;
  if uid <> row_g.accountant_user_id and uid <> row_g.client_user_id then
    raise exception 'not_party_to_grant';
  end if;
  if uid = row_g.accountant_user_id
     and coalesce((row_g.permissions ->> 'comment')::boolean, false) is not true then
    raise exception 'comment_not_permitted';
  end if;
  insert into public.jovatax_accountant_comments (
    grant_id, author_user_id, client_user_id, resource_type, resource_id, body
  ) values (
    p_grant_id, uid, row_g.client_user_id, coalesce(p_resource_type, 'dossier'), p_resource_id, trim(p_body)
  )
  returning id into cid;

  insert into public.jovatax_accountant_access_log (grant_id, actor_user_id, client_user_id, action, resource_type, resource_id)
  values (p_grant_id, uid, row_g.client_user_id, 'comment_added', p_resource_type, p_resource_id);

  return jsonb_build_object('ok', true, 'comment_id', cid);
end;
$$;

-- Harden: revoke anon on new RPCs
revoke all on function public.jovatax_invite_accountant(text, jsonb, jsonb, text) from public, anon;
grant execute on function public.jovatax_invite_accountant(text, jsonb, jsonb, text) to authenticated;

revoke all on function public.jovatax_accept_accountant_invite(text) from public, anon;
grant execute on function public.jovatax_accept_accountant_invite(text) to authenticated;

revoke all on function public.jovatax_revoke_accountant_grant(uuid, text) from public, anon;
grant execute on function public.jovatax_revoke_accountant_grant(uuid, text) to authenticated;

revoke all on function public.jovatax_update_accountant_share(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.jovatax_update_accountant_share(uuid, jsonb, jsonb) to authenticated;

revoke all on function public.jovatax_log_accountant_access(uuid, text, text, text, jsonb) from public, anon;
grant execute on function public.jovatax_log_accountant_access(uuid, text, text, text, jsonb) to authenticated;

revoke all on function public.jovatax_accountant_add_comment(uuid, text, text, text) from public, anon;
grant execute on function public.jovatax_accountant_add_comment(uuid, text, text, text) to authenticated;
