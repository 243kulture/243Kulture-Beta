-- DRAFT tip only — NE PAS apply live sans GO.
-- Phase 7 : documenter / expliciter le deny-all volontaire (0-policy) SANS élargir l’accès client.
-- Tables concernées (audit) : jovatax_app_config, jovatax_beta_invitations, jovatax_legal_required_versions.
-- Pattern : RLS enabled + revoke ALL client + commentaires. Pas de nouvelle policy SELECT client.

do $$
begin
  if to_regclass('public.jovatax_app_config') is not null then
    alter table public.jovatax_app_config enable row level security;
    revoke all on table public.jovatax_app_config from anon, authenticated;
    comment on table public.jovatax_app_config is
      'Config app — RLS on, 0 client policies (deny-all volontaire). Lecture via SECURITY DEFINER RPCs uniquement. Sync client ne lit pas cette table.';
  end if;

  if to_regclass('public.jovatax_beta_invitations') is not null then
    alter table public.jovatax_beta_invitations enable row level security;
    revoke all on table public.jovatax_beta_invitations from anon, authenticated;
    comment on table public.jovatax_beta_invitations is
      'Invitations bêta — RLS on, 0 client policies (deny-all). Redeem via jovatax_redeem_invitation / Edge service_role. Ne pas élargir SELECT authentifié.';
  end if;

  if to_regclass('public.jovatax_legal_required_versions') is not null then
    alter table public.jovatax_legal_required_versions enable row level security;
    revoke all on table public.jovatax_legal_required_versions from anon, authenticated;
    comment on table public.jovatax_legal_required_versions is
      'Versions légales requises — RLS on, 0 client policies (deny-all). Lecture via SECURITY DEFINER. Sync métier ne dépend pas de SELECT direct.';
  end if;
end $$;

-- Note SECURITY DEFINER : les RPC Jovatax (gates, redeem, plan) restent nécessaires.
-- Revue grants = HUMAN + GO. Leaked-password protection = Dashboard HUMAN — ne pas activer ici.
