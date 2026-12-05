-- DRAFT additive migration — GO tip ITAA multi-version + company custom chart.
-- NO DROP / TRUNCATE / rewrite of historical account numbers.
-- RLS owner-only (+ accountant read for reports). Engine-only exposure flags.
-- Apply only when tip Supabase is available; does not rewrite ledger history.

create table if not exists public.jovatax_pcmn_chart_versions (
  id text primary key,
  title text not null,
  source_pdf text not null,
  entity_scope text not null default 'entreprises'
    check (entity_scope in ('entreprises','asbl_fondations','other')),
  status text not null default 'draft'
    check (status in ('draft','active','retired')),
  exposure text not null default 'engine_only',
  client_facing boolean not null default false,
  printable boolean not null default false,
  subdivision_61 text check (subdivision_61 in ('nature','destination','informal','n/a')),
  created_at timestamptz not null default now()
);

create table if not exists public.jovatax_pcmn_accounts (
  chart_version_id text not null
    references public.jovatax_pcmn_chart_versions(id),
  code text not null,
  label text not null,
  class smallint not null check (class between 0 and 7),
  parent_code text,
  kind text,
  vat_related boolean not null default false,
  simplified boolean not null default false,
  meta jsonb not null default '{}'::jsonb,
  primary key (chart_version_id, code)
);

create table if not exists public.jovatax_pcmn_account_maps (
  from_version_id text not null,
  from_code text not null,
  to_version_id text not null,
  to_code text,
  match_kind text not null
    check (match_kind in ('exact','partial','reclass','none')),
  gate_id text,
  proposed_code text,
  note text,
  primary key (from_version_id, from_code, to_version_id)
);

create table if not exists public.jovatax_pcmn_category_maps (
  chart_version_id text not null
    references public.jovatax_pcmn_chart_versions(id),
  category text not null,
  charge_code text,
  asset_code text,
  map_kind text not null default 'exact'
    check (map_kind in ('exact','partial','reclass','none')),
  gate_id text,
  proposed_code text,
  note text,
  primary key (chart_version_id, category)
);

-- Per-company personalized children (NOT official ITAA). Soft-disable via enabled.
create table if not exists public.jovatax_company_chart_accounts (
  company_id uuid not null,
  code text not null,
  label text not null,
  parent_code text not null,
  base_chart_version_id text not null default 'PCMN_ITAA_ENT_2021_V1',
  kind text,
  enabled boolean not null default true,
  journal_ref_count integer not null default 0 check (journal_ref_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (company_id, code)
);

create table if not exists public.jovatax_company_chart_audit (
  id bigserial primary key,
  company_id uuid not null,
  action text not null,
  code text,
  detail text,
  actor text,
  at timestamptz not null default now()
);

create index if not exists jovatax_company_chart_audit_company_idx
  on public.jovatax_company_chart_audit (company_id, at desc);

-- Seed versions (additive upsert). Tip GO 2026-11-26: ITAA active; SIMPLIFIE retired (present).
-- Fresh installs get switched defaults; 170000 migration covers already-seeded tip DBs.
insert into public.jovatax_pcmn_chart_versions as v
  (id, title, source_pdf, entity_scope, status, exposure, client_facing, printable, subdivision_61)
values
  (
    'PCMN_BE_SIMPLIFIE_V1',
    'Plan comptable minimum normalisé — extrait simplifié',
    'jovatax-pcmn-source-plan_comptable51.pdf',
    'entreprises',
    'retired',
    'engine_only',
    false,
    false,
    'informal'
  ),
  (
    'PCMN_ITAA_ENT_2021_V1',
    'Plan comptable ITAA entreprises 2021 (engine corpus)',
    'Plan-comptable-ITAA11.pdf',
    'entreprises',
    'active',
    'engine_only',
    false,
    false,
    'nature'
  )
on conflict (id) do update set
  title = excluded.title,
  source_pdf = excluded.source_pdf,
  subdivision_61 = excluded.subdivision_61,
  exposure = 'engine_only',
  client_facing = false,
  printable = false;
  -- status intentionally NOT overwritten on re-apply (preserve active/retired switches)

-- Optional: stamp columns on ledger IF table already exists (Beta: often absent).
do $$
begin
  if to_regclass('public.jovatax_ledger_entries') is not null then
    alter table public.jovatax_ledger_entries
      add column if not exists chart_version_id text,
      add column if not exists pcmn_source text;
    -- NEVER rewrite existing account values here.
  end if;
end $$;

-- RLS
alter table public.jovatax_pcmn_chart_versions enable row level security;
alter table public.jovatax_pcmn_accounts enable row level security;
alter table public.jovatax_pcmn_account_maps enable row level security;
alter table public.jovatax_pcmn_category_maps enable row level security;
alter table public.jovatax_company_chart_accounts enable row level security;
alter table public.jovatax_company_chart_audit enable row level security;

-- Chart referential: authenticated read (engine corpus); no public client dump.
drop policy if exists jovatax_pcmn_versions_select on public.jovatax_pcmn_chart_versions;
create policy jovatax_pcmn_versions_select on public.jovatax_pcmn_chart_versions
  for select to authenticated using (true);

drop policy if exists jovatax_pcmn_accounts_select on public.jovatax_pcmn_accounts;
create policy jovatax_pcmn_accounts_select on public.jovatax_pcmn_accounts
  for select to authenticated using (true);

drop policy if exists jovatax_pcmn_maps_select on public.jovatax_pcmn_account_maps;
create policy jovatax_pcmn_maps_select on public.jovatax_pcmn_account_maps
  for select to authenticated using (true);

drop policy if exists jovatax_pcmn_cat_maps_select on public.jovatax_pcmn_category_maps;
create policy jovatax_pcmn_cat_maps_select on public.jovatax_pcmn_category_maps
  for select to authenticated using (true);

-- Company chart: owner isolation (company_id = auth.uid() dossier owner pattern).
-- Align with existing jovatax company ownership when present; fallback auth.uid().
drop policy if exists jovatax_company_chart_owner on public.jovatax_company_chart_accounts;
create policy jovatax_company_chart_owner on public.jovatax_company_chart_accounts
  for all to authenticated
  using (company_id = auth.uid())
  with check (company_id = auth.uid());

drop policy if exists jovatax_company_chart_audit_owner on public.jovatax_company_chart_audit;
create policy jovatax_company_chart_audit_owner on public.jovatax_company_chart_audit
  for all to authenticated
  using (company_id = auth.uid())
  with check (company_id = auth.uid());
