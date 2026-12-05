-- DRAFT tip only — NE PAS apply sur Supabase live/prod sans GO séparé.
-- Versioning serveur : current / min_supported / published_at / availability / changelog / severity.
-- Lecture client via SECURITY DEFINER RPC (pas d'élargissement SELECT table pour anon).

create table if not exists public.jovatax_app_version_policy (
  id text primary key default 'default',
  current_version text not null,
  min_supported_version text not null,
  published_at timestamptz not null default now(),
  availability text not null default 'available'
    check (availability in ('available', 'maintenance', 'deprecated')),
  changelog jsonb not null default '[]'::jsonb,
  severity text not null default 'info'
    check (severity in ('info', 'soft', 'force')),
  platforms jsonb not null default '{"web":true,"pwa":true,"android":true,"ios":true}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.jovatax_app_version_policy enable row level security;

-- Deny-all client direct (comme app_config) — lecture via RPC uniquement.
revoke all on table public.jovatax_app_version_policy from anon, authenticated;

comment on table public.jovatax_app_version_policy is
  'Policy version app Jovatax — lecture via jovatax_get_app_version_policy() uniquement ; pas de PostgREST client direct.';

insert into public.jovatax_app_version_policy (
  id, current_version, min_supported_version, published_at, availability, changelog, severity
) values (
  'default',
  '0.1.1',
  '0.1.0',
  now(),
  'available',
  '[
    {"type":"fix","text":"Sync multi-appareil avec confirmation serveur."},
    {"type":"fix","text":"Fin du wipe delete-all+insert sur factures/dépenses/docs."},
    {"type":"feature","text":"What’s New après absence + indicateur de sync."}
  ]'::jsonb,
  'soft'
)
on conflict (id) do nothing;

create or replace function public.jovatax_get_app_version_policy()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  row_data public.jovatax_app_version_policy%rowtype;
begin
  select * into row_data from public.jovatax_app_version_policy where id = 'default';
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'current_version', row_data.current_version,
    'min_supported_version', row_data.min_supported_version,
    'published_at', row_data.published_at,
    'availability', row_data.availability,
    'changelog', row_data.changelog,
    'severity', row_data.severity,
    'platforms', row_data.platforms
  );
end;
$$;

revoke all on function public.jovatax_get_app_version_policy() from public;
grant execute on function public.jovatax_get_app_version_policy() to authenticated;
