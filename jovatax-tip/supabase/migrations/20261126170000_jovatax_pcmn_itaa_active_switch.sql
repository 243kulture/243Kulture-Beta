-- Tip-only GO 2026-11-26: activate PCMN_ITAA_ENT_2021_V1; keep SIMPLIFIE present retired.
-- Additive status switch only. No DROP / TRUNCATE / rewrite of ledger account numbers.
-- Do NOT apply on prod/live without separate GO. Peppol / auto-POSTED remain BLOCKED.
-- A2–A11 maps stay ACCOUNTANT_REQUIRED (human gate).

-- Fresh-install-friendly company chart default base → ITAA (existing rows untouched).
alter table if exists public.jovatax_company_chart_accounts
  alter column base_chart_version_id set default 'PCMN_ITAA_ENT_2021_V1';

-- Switch chart statuses (idempotent). SIMPLIFIE stays registered, non-active.
update public.jovatax_pcmn_chart_versions
set status = 'retired'
where id = 'PCMN_BE_SIMPLIFIE_V1'
  and status <> 'retired';

update public.jovatax_pcmn_chart_versions
set status = 'active'
where id = 'PCMN_ITAA_ENT_2021_V1'
  and status <> 'active';

-- Safety: ensure at most one active chart (retire any other active leftovers).
update public.jovatax_pcmn_chart_versions
set status = 'retired'
where status = 'active'
  and id <> 'PCMN_ITAA_ENT_2021_V1';
