-- Jovatax — 4 plans Premium (Essentiel / Standard / Standard Plus / Pro+)
-- Droits, quotas IA fenêtre 5h, délégation, rappels, rapports — enforcement serveur.
-- Mémoire conversationnelle ≠ ledger officiel.

-- ---------------------------------------------------------------------------
-- 1) Expand plan enum + migrate legacy premium → standard_plus
-- ---------------------------------------------------------------------------
alter table public.jovatax_profiles drop constraint if exists jovatax_profiles_plan_check;

update public.jovatax_profiles
set plan = 'standard_plus'
where plan = 'premium';

alter table public.jovatax_profiles
  add constraint jovatax_profiles_plan_check
  check (plan in ('essentiel', 'standard', 'standard_plus', 'pro_plus', 'premium'));

-- Keep accepting legacy 'premium' writes briefly; app + RPC normalize to standard_plus.

alter table public.jovatax_subscriptions
  add column if not exists plan text not null default 'essentiel';

alter table public.jovatax_subscriptions
  add column if not exists mollie_price_id text;

alter table public.jovatax_subscriptions
  add column if not exists amount_value text;

-- ---------------------------------------------------------------------------
-- 2) Guard: clients cannot self-upgrade paid plans / forge plan_source
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_profiles_guard_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_service boolean := (auth.role() = 'service_role');
begin
  if is_service then
    return new;
  end if;

  -- Normalize legacy
  if new.plan = 'premium' then
    new.plan := 'standard_plus';
  end if;

  -- Never allow client to set mollie/admin source
  if new.plan_source is distinct from old.plan_source
     and new.plan_source in ('mollie', 'admin') then
    raise exception 'forbidden_plan_source';
  end if;

  -- Paid plan change only via service role (webhook / admin)
  if new.plan is distinct from old.plan then
    if new.plan <> 'essentiel' and not is_service then
      -- Allow downgrade to essentiel only
      if old.plan in ('standard', 'standard_plus', 'pro_plus', 'premium') and new.plan = 'essentiel' then
        new.plan_source := 'default';
        return new;
      end if;
      raise exception 'forbidden_plan_upgrade';
    end if;
  end if;

  -- Insert path: force essentiel unless service
  if tg_op = 'INSERT' and not is_service then
    new.plan := 'essentiel';
    new.plan_source := coalesce(nullif(new.plan_source, 'mollie'), 'default');
    if new.plan_source = 'admin' then
      new.plan_source := 'default';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_jovatax_profiles_guard_plan on public.jovatax_profiles;
create trigger trg_jovatax_profiles_guard_plan
  before insert or update on public.jovatax_profiles
  for each row execute function public.jovatax_profiles_guard_plan();

-- ---------------------------------------------------------------------------
-- 3) AI exchanges — sliding 5h window, idempotent
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_ai_exchanges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  idempotency_key text not null,
  plan_at_time text not null,
  message_preview text,
  status text not null default 'counted' check (status in ('counted', 'rejected', 'error', 'duplicate')),
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index if not exists jovatax_ai_exchanges_user_window_idx
  on public.jovatax_ai_exchanges (user_id, created_at desc)
  where status = 'counted';

alter table public.jovatax_ai_exchanges enable row level security;

drop policy if exists jovatax_ai_exchanges_select on public.jovatax_ai_exchanges;
create policy jovatax_ai_exchanges_select on public.jovatax_ai_exchanges
  for select using (auth.uid() = user_id);
-- inserts via RPC security definer only

revoke all on public.jovatax_ai_exchanges from anon;
grant select on public.jovatax_ai_exchanges to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Effective plan RPC (4 tiers + subscription restrictions)
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_normalize_plan(p text)
returns text
language sql
immutable
as $$
  select case
    when lower(coalesce(p, '')) in ('premium', 'standard_plus') then 'standard_plus'
    when lower(coalesce(p, '')) = 'standard' then 'standard'
    when lower(coalesce(p, '')) in ('pro_plus', 'pro', 'pro+') then 'pro_plus'
    when lower(coalesce(p, '')) in ('essentiel', 'free') then 'essentiel'
    else 'essentiel'
  end;
$$;

create or replace function public.jovatax_plan_ai_limit(p_plan text)
returns int
language sql
immutable
as $$
  select case public.jovatax_normalize_plan(p_plan)
    when 'essentiel' then 10
    when 'standard' then 25
    when 'standard_plus' then 80
    when 'pro_plus' then null
    else 10
  end;
$$;

create or replace function public.jovatax_effective_plan(p_uid uuid default auth.uid())
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r record;
  sub record;
  eff text;
  src text;
begin
  if p_uid is null then
    return jsonb_build_object(
      'plan', 'essentiel', 'source', 'anonymous', 'premium', false, 'paid', false
    );
  end if;
  if p_uid is distinct from auth.uid() and auth.uid() is not null then
    if auth.role() <> 'service_role' then
      raise exception 'forbidden';
    end if;
  end if;

  select plan, plan_source into r from public.jovatax_profiles where user_id = p_uid;
  if not found then
    return jsonb_build_object(
      'plan', 'essentiel', 'source', 'default', 'premium', false, 'paid', false
    );
  end if;

  src := coalesce(r.plan_source, 'default');
  eff := public.jovatax_normalize_plan(r.plan);

  select status, plan as sub_plan into sub
  from public.jovatax_subscriptions where user_id = p_uid;

  -- Restrictions failed/cancelled/expired/past_due
  if found and sub.status in ('cancelled', 'past_due') then
    -- treat cancelled/past_due as essentiel unless admin grant
    if src <> 'admin' then
      eff := 'essentiel';
      src := 'restricted_' || sub.status;
    end if;
  end if;

  -- Paid plans require mollie|admin
  if eff <> 'essentiel' and src not in ('mollie', 'admin') then
    eff := 'essentiel';
  end if;

  -- inactive subscription + mollie without admin → essentiel
  if found and sub.status = 'inactive' and src = 'mollie' then
    eff := 'essentiel';
    src := 'inactive_subscription';
  end if;

  return jsonb_build_object(
    'plan', eff,
    'source', src,
    'premium', eff in ('standard_plus', 'pro_plus'),
    'paid', eff in ('standard', 'standard_plus', 'pro_plus'),
    'subscription_status', coalesce(sub.status, 'none')
  );
end;
$$;

revoke all on function public.jovatax_effective_plan(uuid) from public;
revoke all on function public.jovatax_effective_plan(uuid) from anon;
grant execute on function public.jovatax_effective_plan(uuid) to authenticated;
grant execute on function public.jovatax_effective_plan(uuid) to service_role;

create or replace function public.jovatax_can_use_premium_assistant(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (public.jovatax_effective_plan(p_uid)->>'plan') in ('standard_plus', 'pro_plus'),
    false
  );
$$;

create or replace function public.jovatax_can_use_feature(p_feature text, p_uid uuid default auth.uid())
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  eff text;
  min_plan text;
  ord int;
  min_ord int;
begin
  eff := coalesce(public.jovatax_effective_plan(p_uid)->>'plan', 'essentiel');
  min_plan := case p_feature
    when 'dashboard_estimate' then 'essentiel'
    when 'jovatax_check' then 'essentiel'
    when 'assistant_basic' then 'essentiel'
    when 'assistant_memory' then 'essentiel'
    when 'advisor_alerts' then 'essentiel'
    when 'invoice_understanding' then 'standard'
    when 'light_personalization' then 'standard'
    when 'assistant_premium' then 'standard_plus'
    when 'advisor_full' then 'standard_plus'
    when 'simulations' then 'standard_plus'
    when 'ipp_detail' then 'standard_plus'
    when 'reports_basic' then 'standard_plus'
    when 'reports_excel_pdf' then 'pro_plus'
    when 'payment_reminders' then 'pro_plus'
    when 'payment_tracking' then 'pro_plus'
    when 'delegation' then 'pro_plus'
    when 'accountant_exchange' then 'pro_plus'
    when 'autonomous_financial' then 'pro_plus'
    else null
  end;
  if min_plan is null then return false; end if;
  ord := case eff when 'essentiel' then 0 when 'standard' then 1 when 'standard_plus' then 2 when 'pro_plus' then 3 else 0 end;
  min_ord := case min_plan when 'essentiel' then 0 when 'standard' then 1 when 'standard_plus' then 2 when 'pro_plus' then 3 else 99 end;
  return ord >= min_ord;
end;
$$;

revoke all on function public.jovatax_can_use_feature(text, uuid) from public;
grant execute on function public.jovatax_can_use_feature(text, uuid) to authenticated;
grant execute on function public.jovatax_can_use_feature(text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 5) AI quota status + consume (concurrent-safe, no double-count)
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_ai_quota_status(p_uid uuid default auth.uid())
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  eff jsonb;
  plan text;
  lim int;
  used int;
  window_seconds int := 18000; -- 5h
  oldest timestamptz;
  resets_at timestamptz;
begin
  if p_uid is null then
    return jsonb_build_object('plan', 'essentiel', 'limit', 10, 'used', 0, 'remaining', 10, 'atLimit', false);
  end if;
  if p_uid is distinct from auth.uid() and auth.role() <> 'service_role' then
    raise exception 'forbidden';
  end if;
  eff := public.jovatax_effective_plan(p_uid);
  plan := eff->>'plan';
  lim := public.jovatax_plan_ai_limit(plan);

  select count(*), min(created_at) into used, oldest
  from public.jovatax_ai_exchanges
  where user_id = p_uid
    and status = 'counted'
    and created_at > now() - make_interval(secs => window_seconds);

  if lim is null then
    -- Pro+ fair-use soft cap
    return jsonb_build_object(
      'plan', plan,
      'limit', null,
      'used', used,
      'remaining', null,
      'atLimit', used >= 400,
      'unlimited', true,
      'fairUse', true,
      'softCap', 400,
      'windowSeconds', window_seconds,
      'resetsAt', case when oldest is not null then oldest + make_interval(secs => window_seconds) else null end,
      'message', case when used >= 400
        then 'Seuil technique anti-abus atteint (fair use Pro+).'
        else 'Pro+ : pas de quota artificiel — fair use actif.'
      end
    );
  end if;

  resets_at := case when oldest is not null then oldest + make_interval(secs => window_seconds) else null end;

  return jsonb_build_object(
    'plan', plan,
    'limit', lim,
    'used', used,
    'remaining', greatest(0, lim - used),
    'atLimit', used >= lim,
    'unlimited', false,
    'fairUse', false,
    'windowSeconds', window_seconds,
    'resetsAt', resets_at,
    'message', case when used >= lim
      then format('Limite atteinte (%s échanges / 5 h). Historique conservé — upgrade pour continuer.', lim)
      else format('%s échange(s) restant(s) sur %s (fenêtre 5 h).', greatest(0, lim - used), lim)
    end
  );
end;
$$;

revoke all on function public.jovatax_ai_quota_status(uuid) from public;
grant execute on function public.jovatax_ai_quota_status(uuid) to authenticated;

create or replace function public.jovatax_consume_ai_exchange(
  p_idempotency_key text,
  p_message_preview text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  eff jsonb;
  plan text;
  lim int;
  used int;
  quota jsonb;
  existing_id uuid;
begin
  if uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'invalid_idempotency_key';
  end if;

  -- Serialize per user (concurrent requests)
  perform pg_advisory_xact_lock(hashtext(uid::text));

  select id into existing_id
  from public.jovatax_ai_exchanges
  where user_id = uid and idempotency_key = p_idempotency_key;

  if existing_id is not null then
    quota := public.jovatax_ai_quota_status(uid);
    return jsonb_build_object('ok', true, 'counted', false, 'reason', 'duplicate', 'quota', quota);
  end if;

  eff := public.jovatax_effective_plan(uid);
  plan := eff->>'plan';
  lim := public.jovatax_plan_ai_limit(plan);

  select count(*) into used
  from public.jovatax_ai_exchanges
  where user_id = uid
    and status = 'counted'
    and created_at > now() - interval '5 hours';

  if lim is not null and used >= lim then
    quota := public.jovatax_ai_quota_status(uid);
    raise exception 'QUOTA_EXCEEDED' using errcode = 'P0001', detail = quota::text;
  end if;

  -- Pro+ soft abuse cap
  if lim is null and used >= 400 then
    quota := public.jovatax_ai_quota_status(uid);
    raise exception 'QUOTA_EXCEEDED' using errcode = 'P0001', detail = quota::text;
  end if;

  insert into public.jovatax_ai_exchanges (user_id, idempotency_key, plan_at_time, message_preview, status)
  values (uid, p_idempotency_key, plan, left(coalesce(p_message_preview, ''), 200), 'counted');

  quota := public.jovatax_ai_quota_status(uid);
  return jsonb_build_object('ok', true, 'counted', true, 'reason', 'accepted', 'quota', quota);
exception
  when unique_violation then
    quota := public.jovatax_ai_quota_status(uid);
    return jsonb_build_object('ok', true, 'counted', false, 'reason', 'duplicate', 'quota', quota);
end;
$$;

revoke all on function public.jovatax_consume_ai_exchange(text, text) from public;
grant execute on function public.jovatax_consume_ai_exchange(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Pro+ delegation grants + action journal
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_delegation_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending_confirm'
    check (status in ('pending_confirm', 'active', 'expired', 'revoked', 'completed')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consent jsonb not null,
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_delegation_grants_user_idx
  on public.jovatax_delegation_grants (user_id, status, expires_at desc);

create table if not exists public.jovatax_delegation_actions (
  id uuid primary key default gen_random_uuid(),
  grant_id uuid not null references public.jovatax_delegation_grants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  action_kind text not null,
  before_state jsonb,
  after_state jsonb,
  status text not null check (status in ('executed', 'blocked', 'needs_intervention', 'confirmed')),
  note text,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_delegation_actions_grant_idx
  on public.jovatax_delegation_actions (grant_id, created_at);

alter table public.jovatax_delegation_grants enable row level security;
alter table public.jovatax_delegation_actions enable row level security;

drop policy if exists jovatax_delegation_grants_all on public.jovatax_delegation_grants;
create policy jovatax_delegation_grants_all on public.jovatax_delegation_grants
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists jovatax_delegation_actions_all on public.jovatax_delegation_actions;
create policy jovatax_delegation_actions_all on public.jovatax_delegation_actions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.jovatax_delegation_grants from anon;
revoke all on public.jovatax_delegation_actions from anon;
grant select, insert, update on public.jovatax_delegation_grants to authenticated;
grant select, insert on public.jovatax_delegation_actions to authenticated;

create or replace function public.jovatax_create_delegation(p_consent jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  duration int;
  expires timestamptz;
  gid uuid;
  row_g public.jovatax_delegation_grants%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.jovatax_can_use_feature('delegation', uid) then
    raise exception 'PLAN_REQUIRED';
  end if;
  if coalesce((p_consent->>'termsAcknowledged')::boolean, false) is not true then
    raise exception 'TERMS_REQUIRED';
  end if;
  duration := least(greatest(coalesce((p_consent->>'durationMinutes')::int, 60), 5), 240);
  expires := now() + make_interval(mins => duration);

  -- Expire any active grants first (no silent stack)
  update public.jovatax_delegation_grants
  set status = 'expired'
  where user_id = uid and status = 'active' and expires_at <= now();

  insert into public.jovatax_delegation_grants (user_id, status, starts_at, expires_at, consent)
  values (
    uid,
    'active',
    now(),
    expires,
    p_consent || jsonb_build_object('acknowledgedAt', now(), 'durationMinutes', duration)
  )
  returning id into gid;

  select * into row_g from public.jovatax_delegation_grants where id = gid;
  return to_jsonb(row_g);
end;
$$;

create or replace function public.jovatax_revoke_delegation(p_grant_id uuid, p_reason text default 'user_revoke')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row_g public.jovatax_delegation_grants%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  update public.jovatax_delegation_grants
  set status = 'revoked', revoked_at = now(), revoke_reason = p_reason
  where id = p_grant_id and user_id = uid and status = 'active'
  returning * into row_g;
  if not found then
    raise exception 'NOT_FOUND_OR_INACTIVE';
  end if;
  return to_jsonb(row_g);
end;
$$;

create or replace function public.jovatax_active_delegation(p_uid uuid default auth.uid())
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  row_g public.jovatax_delegation_grants%rowtype;
begin
  if p_uid is null then return null; end if;
  if p_uid is distinct from auth.uid() and auth.role() <> 'service_role' then
    raise exception 'forbidden';
  end if;
  -- Auto-expire
  update public.jovatax_delegation_grants
  set status = 'expired'
  where user_id = p_uid and status = 'active' and expires_at <= now();

  select * into row_g
  from public.jovatax_delegation_grants
  where user_id = p_uid and status = 'active' and expires_at > now()
  order by created_at desc
  limit 1;
  if not found then return null; end if;
  return to_jsonb(row_g);
end;
$$;

create or replace function public.jovatax_log_delegation_action(
  p_grant_id uuid,
  p_action_kind text,
  p_before jsonb default null,
  p_after jsonb default null,
  p_status text default 'executed',
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  g public.jovatax_delegation_grants%rowtype;
  aid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into g from public.jovatax_delegation_grants where id = p_grant_id and user_id = uid;
  if not found then raise exception 'GRANT_NOT_FOUND'; end if;
  if g.status <> 'active' or g.expires_at <= now() then
    insert into public.jovatax_delegation_actions (grant_id, user_id, action_kind, before_state, after_state, status, note)
    values (p_grant_id, uid, p_action_kind, p_before, p_after, 'blocked', 'grant inactive or expired')
    returning id into aid;
    return jsonb_build_object('ok', false, 'status', 'blocked', 'id', aid);
  end if;
  -- Sensitive actions cannot be auto-logged as executed without confirmed status
  if p_action_kind in (
    'start_payment', 'change_bank_details', 'tax_filing', 'issue_invoice', 'cancel_invoice',
    'change_fiscal_data', 'sign_contract', 'exceptional_communication', 'irreversible_financial',
    'send_peppol', 'delete_data'
  ) and p_status = 'executed' then
    p_status := 'needs_intervention';
    p_note := coalesce(p_note, 'sensitive action requires explicit confirm');
  end if;
  insert into public.jovatax_delegation_actions (grant_id, user_id, action_kind, before_state, after_state, status, note)
  values (p_grant_id, uid, p_action_kind, p_before, p_after, p_status, p_note)
  returning id into aid;
  return jsonb_build_object('ok', true, 'id', aid, 'status', p_status);
end;
$$;

revoke all on function public.jovatax_create_delegation(jsonb) from public;
revoke all on function public.jovatax_revoke_delegation(uuid, text) from public;
revoke all on function public.jovatax_active_delegation(uuid) from public;
revoke all on function public.jovatax_log_delegation_action(uuid, text, jsonb, jsonb, text, text) from public;
grant execute on function public.jovatax_create_delegation(jsonb) to authenticated;
grant execute on function public.jovatax_revoke_delegation(uuid, text) to authenticated;
grant execute on function public.jovatax_active_delegation(uuid) to authenticated;
grant execute on function public.jovatax_log_delegation_action(uuid, text, jsonb, jsonb, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Payment reminders (dedup) + reports metadata
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_payment_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  invoice_id text not null,
  channel text not null default 'email',
  status text not null check (status in ('queued', 'sent', 'blocked', 'failed')),
  reason text,
  client_email text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists jovatax_payment_reminders_dedup_idx
  on public.jovatax_payment_reminders (user_id, invoice_id, sent_at desc);

alter table public.jovatax_payment_reminders enable row level security;
drop policy if exists jovatax_payment_reminders_all on public.jovatax_payment_reminders;
create policy jovatax_payment_reminders_all on public.jovatax_payment_reminders
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.jovatax_payment_reminders from anon;
grant select, insert on public.jovatax_payment_reminders to authenticated;

create table if not exists public.jovatax_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period_from date,
  period_to date,
  sources jsonb not null default '["jovatax_workspace"]'::jsonb,
  limits jsonb not null default '[]'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  storage_path text,
  format text not null check (format in ('csv', 'pdf', 'both')),
  created_at timestamptz not null default now()
);

create index if not exists jovatax_reports_user_idx on public.jovatax_reports (user_id, created_at desc);
alter table public.jovatax_reports enable row level security;
drop policy if exists jovatax_reports_all on public.jovatax_reports;
create policy jovatax_reports_all on public.jovatax_reports
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.jovatax_reports from anon;
grant select, insert, delete on public.jovatax_reports to authenticated;

create or replace function public.jovatax_record_payment_reminder(
  p_invoice_id text,
  p_client_email text,
  p_force boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  recent timestamptz;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.jovatax_can_use_feature('payment_reminders', uid) then
    insert into public.jovatax_payment_reminders (user_id, invoice_id, status, reason, client_email)
    values (uid, p_invoice_id, 'blocked', 'PLAN_REQUIRED', p_client_email);
    return jsonb_build_object('status', 'BLOCKED', 'reason', 'PLAN_REQUIRED');
  end if;
  -- Without real email provider secret, always BLOCKED (honest)
  -- Edge/env flag checked client-side; server also refuses silent success
  select sent_at into recent
  from public.jovatax_payment_reminders
  where user_id = uid and invoice_id = p_invoice_id and status = 'sent'
    and sent_at > now() - interval '48 hours'
  order by sent_at desc limit 1;
  if recent is not null and not p_force then
    insert into public.jovatax_payment_reminders (user_id, invoice_id, status, reason, client_email)
    values (uid, p_invoice_id, 'blocked', 'DUPLICATE_PREVENTION', p_client_email);
    return jsonb_build_object('status', 'BLOCKED', 'reason', 'DUPLICATE_PREVENTION', 'lastSentAt', recent);
  end if;
  insert into public.jovatax_payment_reminders (user_id, invoice_id, status, reason, client_email)
  values (uid, p_invoice_id, 'blocked', 'NO_EMAIL_PROVIDER', p_client_email);
  return jsonb_build_object(
    'status', 'BLOCKED',
    'reason', 'NO_EMAIL_PROVIDER',
    'message', 'Configurer un provider e-mail (secrets Edge) — aucun envoi simulé.'
  );
end;
$$;

revoke all on function public.jovatax_record_payment_reminder(text, text, boolean) from public;
grant execute on function public.jovatax_record_payment_reminder(text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Mollie payments: store target plan
-- ---------------------------------------------------------------------------
alter table public.jovatax_mollie_payments
  add column if not exists target_plan text;

alter table public.jovatax_mollie_payments
  add column if not exists metadata jsonb default '{}'::jsonb;
