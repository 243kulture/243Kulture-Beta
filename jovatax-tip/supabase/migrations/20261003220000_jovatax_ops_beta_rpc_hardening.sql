-- OPS BÊTA : durcir grants PUBLIC / anon + RLS config (pas de features produit)

-- 1) Tables config / versions légales : RLS ON, pas de policy client (= deny API)
alter table public.jovatax_app_config enable row level security;
alter table public.jovatax_legal_required_versions enable row level security;

revoke all on table public.jovatax_app_config from anon, authenticated;
revoke all on table public.jovatax_legal_required_versions from anon, authenticated;

-- 2) Invitations : déjà RLS sans policy ; retirer grants client (defense in depth)
revoke all on table public.jovatax_beta_invitations from anon, authenticated;

-- 3) SECURITY DEFINER : révoquer PUBLIC (héritage anon/authenticated) puis re-grant ciblé
-- Triggers / helpers internes — pas d'appel RPC client
revoke all on function public.jovatax_beta_invitations_enforce_slots() from public, anon, authenticated;
revoke all on function public.jovatax_beta_invitations_sync_status() from public, anon, authenticated;
revoke all on function public.jovatax_beta_can_create_invitation(text) from public, anon, authenticated;
revoke all on function public.jovatax_beta_slot_limits() from public, anon, authenticated;

-- Sonde cross-user : jamais exposée aux clients (policies = owner SECURITY DEFINER)
revoke all on function public.jovatax_legal_compliant(uuid) from public, anon, authenticated;

-- RPCs client autorisés (authenticated uniquement)
revoke all on function public.jovatax_compliance_status() from public, anon;
revoke all on function public.jovatax_beta_slot_counts() from public, anon;
revoke all on function public.jovatax_is_beta_admin(uuid) from public, anon;
revoke all on function public.jovatax_assert_business_gate() from public, anon;
revoke all on function public.jovatax_beta_invite_required() from public, anon;

grant execute on function public.jovatax_compliance_status() to authenticated;
grant execute on function public.jovatax_beta_slot_counts() to authenticated;
grant execute on function public.jovatax_is_beta_admin(uuid) to authenticated;
grant execute on function public.jovatax_assert_business_gate() to authenticated;
grant execute on function public.jovatax_beta_invite_required() to authenticated;

comment on table public.jovatax_app_config is
  'Config app (beta_invite, beta_slots) — lecture via SECURITY DEFINER uniquement ; pas d''accès PostgREST client.';
comment on table public.jovatax_legal_required_versions is
  'Versions légales requises — lecture via SECURITY DEFINER uniquement ; pas d''accès PostgREST client.';
