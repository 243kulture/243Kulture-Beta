-- Jovatax — Admin-granted Pro test access (bêta privée indépendants)
-- Grant/revoke plan_source=admin via SECURITY DEFINER RPCs + audit journal.
-- Does NOT touch Mollie payments, commercial prices, or create fake paid status.
-- D1: default plan pro_plus (admin may pass standard|standard_plus|pro_plus)
-- D2: RPC definer + session flag for trigger
-- D3: admin self-grant allowed
-- D5: paid=true only for mollie; testAccess for admin
-- D7: any ACTIVE beta member (tester or admin)

-- ---------------------------------------------------------------------------
-- 1) Trigger: allow profile plan writes only when RPC sets jovatax.admin_grant
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_profiles_guard_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_service boolean := (auth.role() = 'service_role');
  admin_grant boolean := (coalesce(current_setting('jovatax.admin_grant', true), '') = 'on');
begin
  if is_service or admin_grant then
    return new;
  end if;

  if new.plan = 'premium' then
    new.plan := 'standard_plus';
  end if;

  if new.plan_source is distinct from old.plan_source
     and new.plan_source in ('mollie', 'admin') then
    raise exception 'forbidden_plan_source';
  end if;

  if new.plan is distinct from old.plan then
    if new.plan <> 'essentiel' and not is_service then
      if old.plan in ('standard', 'standard_plus', 'pro_plus', 'premium') and new.plan = 'essentiel' then
        new.plan_source := 'default';
        return new;
      end if;
      raise exception 'forbidden_plan_upgrade';
    end if;
  end if;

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

-- ---------------------------------------------------------------------------
-- 2) Audit journal
-- ---------------------------------------------------------------------------
create table if not exists public.jovatax_plan_admin_grants (
  id uuid primary key default gen_random_uuid(),
  grantee_user_id uuid not null references auth.users (id) on delete cascade,
  granted_by uuid references auth.users (id) on delete set null,
  plan text not null check (plan in ('standard', 'standard_plus', 'pro_plus')),
  reason text,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  revoke_reason text,
  status text not null default 'active' check (status in ('active', 'revoked')),
  constraint jovatax_plan_admin_grants_revoke_consistency check (
    (status = 'active' and revoked_at is null)
    or (status = 'revoked' and revoked_at is not null)
  )
);

create index if not exists jovatax_plan_admin_grants_grantee_idx
  on public.jovatax_plan_admin_grants (grantee_user_id, status);

create index if not exists jovatax_plan_admin_grants_granted_at_idx
  on public.jovatax_plan_admin_grants (granted_at desc);

alter table public.jovatax_plan_admin_grants enable row level security;

drop policy if exists jovatax_plan_admin_grants_select on public.jovatax_plan_admin_grants;
create policy jovatax_plan_admin_grants_select on public.jovatax_plan_admin_grants
  for select using (
    auth.uid() = grantee_user_id
    or public.jovatax_is_beta_admin(auth.uid())
  );

revoke all on table public.jovatax_plan_admin_grants from anon, authenticated;
grant select on table public.jovatax_plan_admin_grants to authenticated;

comment on table public.jovatax_plan_admin_grants is
  'Audit admin Pro test bêta — INSERT/UPDATE via RPC only; never Mollie paid.';

-- ---------------------------------------------------------------------------
-- 3) Effective plan honesty: paid=mollie only; testAccess=admin
-- ---------------------------------------------------------------------------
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
      'plan', 'essentiel', 'source', 'anonymous', 'premium', false, 'paid', false,
      'testAccess', false, 'server', true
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
      'plan', 'essentiel', 'source', 'default', 'premium', false, 'paid', false,
      'testAccess', false, 'server', true
    );
  end if;

  src := coalesce(r.plan_source, 'default');
  eff := public.jovatax_normalize_plan(r.plan);

  select status, plan as sub_plan into sub
  from public.jovatax_subscriptions where user_id = p_uid;

  if found and sub.status in ('cancelled', 'canceled', 'past_due', 'failed', 'expired') then
    if src <> 'admin' then
      eff := 'essentiel';
      src := 'restricted_' || sub.status;
    end if;
  end if;

  if eff <> 'essentiel' and src not in ('mollie', 'admin') then
    eff := 'essentiel';
  end if;

  if found and sub.status = 'inactive' and src = 'mollie' then
    eff := 'essentiel';
    src := 'inactive_subscription';
  end if;

  return jsonb_build_object(
    'plan', eff,
    'source', src,
    'premium', eff in ('standard_plus', 'pro_plus', 'premium'),
    'paid', eff <> 'essentiel' and src = 'mollie',
    'testAccess', eff <> 'essentiel' and src = 'admin',
    'server', true,
    'subscription_status', case when found then sub.status else null end
  );
end;
$$;

revoke all on function public.jovatax_effective_plan(uuid) from public, anon;
grant execute on function public.jovatax_effective_plan(uuid) to authenticated;
grant execute on function public.jovatax_effective_plan(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 4) List ACTIVE beta members for admin grant UI (emails only — no workspace)
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_admin_list_beta_plan_targets()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  rows jsonb;
begin
  if uid is null or not public.jovatax_is_beta_admin(uid) then
    raise exception 'forbidden';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'userId', m.user_id,
      'email', i.email,
      'role', m.role,
      'inviteStatus', i.status,
      'plan', coalesce(public.jovatax_normalize_plan(p.plan), 'essentiel'),
      'planSource', coalesce(p.plan_source, 'default'),
      'testAccess', coalesce(p.plan_source, 'default') = 'admin'
        and public.jovatax_normalize_plan(p.plan) <> 'essentiel',
      'joinedAt', m.joined_at
    )
    order by i.email
  ), '[]'::jsonb)
  into rows
  from public.jovatax_beta_members m
  join public.jovatax_beta_invitations i on i.id = m.invitation_id
  left join public.jovatax_profiles p on p.user_id = m.user_id
  where i.status = 'ACTIVE'
    and i.revoked_at is null;

  return jsonb_build_object('ok', true, 'members', rows);
end;
$$;

revoke all on function public.jovatax_admin_list_beta_plan_targets() from public, anon;
grant execute on function public.jovatax_admin_list_beta_plan_targets() to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Grant Pro test (admin only → ACTIVE beta member)
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_admin_grant_plan(
  p_target_user_id uuid,
  p_plan text default 'pro_plus',
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  target_plan text;
  member_role text;
  invite_status text;
  prev_source text;
  grant_id uuid;
  reason_trim text;
begin
  if uid is null or not public.jovatax_is_beta_admin(uid) then
    raise exception 'forbidden';
  end if;

  if p_target_user_id is null then
    raise exception 'invalid_target';
  end if;

  target_plan := public.jovatax_normalize_plan(p_plan);
  if target_plan not in ('standard', 'standard_plus', 'pro_plus') then
    raise exception 'invalid_plan';
  end if;

  reason_trim := nullif(trim(coalesce(p_reason, '')), '');
  if reason_trim is not null and char_length(reason_trim) > 500 then
    raise exception 'reason_too_long';
  end if;

  select m.role, i.status
  into member_role, invite_status
  from public.jovatax_beta_members m
  join public.jovatax_beta_invitations i on i.id = m.invitation_id
  where m.user_id = p_target_user_id;

  if not found then
    raise exception 'not_beta_member';
  end if;

  if invite_status is distinct from 'ACTIVE' then
    raise exception 'target_not_active';
  end if;

  -- D3: self-grant admin allowed; D7: any ACTIVE member (tester or admin)
  select plan_source into prev_source
  from public.jovatax_profiles where user_id = p_target_user_id;

  if coalesce(prev_source, 'default') = 'mollie' then
    raise exception 'mollie_plan_protected';
  end if;

  perform set_config('jovatax.admin_grant', 'on', true);

  insert into public.jovatax_profiles (user_id, plan, plan_source, preferences)
  values (
    p_target_user_id,
    target_plan,
    'admin',
    jsonb_build_object(
      'billing', jsonb_build_object(
        'chosenPlan', target_plan,
        'choiceStatus', 'active',
        'testAccess', true,
        'chosenAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      )
    )
  )
  on conflict (user_id) do update set
    plan = excluded.plan,
    plan_source = 'admin',
    preferences = jsonb_set(
      coalesce(public.jovatax_profiles.preferences, '{}'::jsonb),
      '{billing}',
      (
        coalesce(public.jovatax_profiles.preferences->'billing', '{}'::jsonb)
        || jsonb_build_object(
          'chosenPlan', target_plan,
          'choiceStatus', 'active',
          'testAccess', true,
          'chosenAt', coalesce(
            public.jovatax_profiles.preferences->'billing'->>'chosenAt',
            to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          )
        )
      ) - 'lastPaymentStatus',
      true
    ),
    updated_at = now();

  -- Close any prior active grant rows for this grantee
  update public.jovatax_plan_admin_grants
  set status = 'revoked',
      revoked_at = now(),
      revoked_by = uid,
      revoke_reason = 'superseded_by_new_grant'
  where grantee_user_id = p_target_user_id
    and status = 'active';

  insert into public.jovatax_plan_admin_grants (
    grantee_user_id, granted_by, plan, reason, status
  ) values (
    p_target_user_id, uid, target_plan, reason_trim, 'active'
  )
  returning id into grant_id;

  return jsonb_build_object(
    'ok', true,
    'plan', target_plan,
    'source', 'admin',
    'testAccess', true,
    'paid', false,
    'grantId', grant_id,
    'targetUserId', p_target_user_id
  );
end;
$$;

revoke all on function public.jovatax_admin_grant_plan(uuid, text, text) from public, anon;
grant execute on function public.jovatax_admin_grant_plan(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Revoke Pro test — downgrade admin grants only; keep account/data
-- ---------------------------------------------------------------------------
create or replace function public.jovatax_admin_revoke_plan(
  p_target_user_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  prev_source text;
  prev_plan text;
  reason_trim text;
  n int;
begin
  if uid is null or not public.jovatax_is_beta_admin(uid) then
    raise exception 'forbidden';
  end if;

  if p_target_user_id is null then
    raise exception 'invalid_target';
  end if;

  reason_trim := nullif(trim(coalesce(p_reason, '')), '');
  if reason_trim is not null and char_length(reason_trim) > 500 then
    raise exception 'reason_too_long';
  end if;

  if not exists (
    select 1 from public.jovatax_beta_members where user_id = p_target_user_id
  ) then
    raise exception 'not_beta_member';
  end if;

  select plan, plan_source into prev_plan, prev_source
  from public.jovatax_profiles where user_id = p_target_user_id;

  if not found then
    return jsonb_build_object(
      'ok', true, 'plan', 'essentiel', 'source', 'default',
      'testAccess', false, 'paid', false, 'already', true
    );
  end if;

  if coalesce(prev_source, 'default') = 'mollie' then
    raise exception 'mollie_plan_protected';
  end if;

  if coalesce(prev_source, 'default') is distinct from 'admin' then
    -- Nothing to revoke; still close stale audit rows if any
    update public.jovatax_plan_admin_grants
    set status = 'revoked',
        revoked_at = coalesce(revoked_at, now()),
        revoked_by = uid,
        revoke_reason = coalesce(reason_trim, 'revoke_no_admin_source')
    where grantee_user_id = p_target_user_id
      and status = 'active';

    return jsonb_build_object(
      'ok', true,
      'plan', public.jovatax_normalize_plan(prev_plan),
      'source', coalesce(prev_source, 'default'),
      'testAccess', false,
      'paid', false,
      'already', true
    );
  end if;

  perform set_config('jovatax.admin_grant', 'on', true);

  update public.jovatax_profiles
  set plan = 'essentiel',
      plan_source = 'default',
      preferences = case
        when preferences ? 'billing' then
          jsonb_set(
            preferences,
            '{billing}',
            (coalesce(preferences->'billing', '{}'::jsonb)
              || jsonb_build_object(
                'choiceStatus', 'selected',
                'testAccess', false
              )
            ) - 'lastPaymentStatus',
            true
          )
        else preferences
      end,
      updated_at = now()
  where user_id = p_target_user_id;

  update public.jovatax_plan_admin_grants
  set status = 'revoked',
      revoked_at = now(),
      revoked_by = uid,
      revoke_reason = reason_trim
  where grantee_user_id = p_target_user_id
    and status = 'active';

  get diagnostics n = row_count;

  return jsonb_build_object(
    'ok', true,
    'plan', 'essentiel',
    'source', 'default',
    'testAccess', false,
    'paid', false,
    'revokedGrants', n,
    'targetUserId', p_target_user_id
  );
end;
$$;

revoke all on function public.jovatax_admin_revoke_plan(uuid, text) from public, anon;
grant execute on function public.jovatax_admin_revoke_plan(uuid, text) to authenticated;

comment on function public.jovatax_admin_grant_plan(uuid, text, text) is
  'Admin bêta: grant plan_source=admin (Pro test). No Mollie. ACTIVE members only.';
comment on function public.jovatax_admin_revoke_plan(uuid, text) is
  'Admin bêta: revoke admin test plan → essentiel/default. Keeps account & business data.';
