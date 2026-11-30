-- Jovatax beta final prep — harden subscriptions RLS + GDPR cascade notes.
-- Client must never write subscription ledger (Mollie webhook / service_role only).
-- Paid plan changes remain blocked by jovatax_profiles_guard_plan.

-- ---------------------------------------------------------------------------
-- 1) jovatax_subscriptions: SELECT-only for authenticated clients
-- ---------------------------------------------------------------------------
drop policy if exists jovatax_subscriptions_write on public.jovatax_subscriptions;
drop policy if exists jovatax_subscriptions_all on public.jovatax_subscriptions;

drop policy if exists jovatax_subscriptions_select on public.jovatax_subscriptions;
create policy jovatax_subscriptions_select on public.jovatax_subscriptions
  for select using (auth.uid() = user_id);

revoke insert, update, delete on public.jovatax_subscriptions from authenticated;
revoke all on public.jovatax_subscriptions from anon;
grant select on public.jovatax_subscriptions to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Effective plan: also restrict on failed / expired / canceled statuses
--    (align with client resolveEffectivePlan)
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
      'plan', 'essentiel', 'source', 'anonymous', 'premium', false, 'paid', false, 'server', true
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
      'plan', 'essentiel', 'source', 'default', 'premium', false, 'paid', false, 'server', true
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
    'paid', eff <> 'essentiel' and src in ('mollie', 'admin'),
    'server', true,
    'subscription_status', case when found then sub.status else null end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Ensure premium GDPR tables are deletable by owner (client fallback path)
-- ---------------------------------------------------------------------------
-- jovatax_ai_exchanges: select-only (insert via RPC) — allow owner delete for GDPR
drop policy if exists jovatax_ai_exchanges_delete on public.jovatax_ai_exchanges;
create policy jovatax_ai_exchanges_delete on public.jovatax_ai_exchanges
  for delete using (auth.uid() = user_id);

grant delete on public.jovatax_ai_exchanges to authenticated;

-- payment reminders / reports / delegation already have owner policies
