-- Comptes réels / mémoire durable : work_state + hardening grants
-- Mémoire assistant : tâches en cours, infos manquantes, next steps, calculs (statuts honnêtes).

alter table public.jovatax_assistant_memory
  add column if not exists work_state jsonb not null default '{}'::jsonb;

comment on column public.jovatax_assistant_memory.work_state is
  'Continuité de travail : pendingTasks, missingInfo, nextSteps, calculations (CONFIRMED|ESTIMATE|PENDING|EXECUTED). Jamais inventé.';

-- Trigger helper plan : ne doit pas être callable via RPC anon/authenticated
revoke all on function public.jovatax_profiles_guard_plan() from anon;
revoke all on function public.jovatax_profiles_guard_plan() from authenticated;
revoke all on function public.jovatax_profiles_guard_plan() from public;

-- Helpers plan : même logique, search_path figé (advisors WARN)
create or replace function public.jovatax_normalize_plan(p text)
returns text
language sql
immutable
set search_path = public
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
set search_path = public
as $$
  select case public.jovatax_normalize_plan(p_plan)
    when 'essentiel' then 10
    when 'standard' then 25
    when 'standard_plus' then 80
    when 'pro_plus' then null
    else 10
  end;
$$;
