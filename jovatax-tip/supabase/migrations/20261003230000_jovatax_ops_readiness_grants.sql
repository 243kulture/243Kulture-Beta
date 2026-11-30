-- OPS READINESS : defense-in-depth grants
-- 1) Retirer TOUT accès anon sur tables Jovatax (RLS ne suffit pas si grants trop larges)
-- 2) Authenticated : CRUD métier uniquement (pas TRUNCATE/TRIGGER/REFERENCES)
-- 3) beta_members : SELECT seul côté client (écritures via Edge service_role)
-- 4) Révoquer EXECUTE client sur RPCs SECURITY DEFINER legacy « social » hors produit Jovatax

-- ---------------------------------------------------------------------------
-- Tables Jovatax : revoke anon + resserrer authenticated
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  client_tables text[] := array[
    'jovatax_profiles',
    'jovatax_invoices',
    'jovatax_expenses',
    'jovatax_documents',
    'jovatax_subscriptions',
    'jovatax_accountant_grants',
    'jovatax_privacy_requests',
    'jovatax_legal_consents',
    'jovatax_beta_consents',
    'jovatax_beta_feedback'
  ];
begin
  foreach t in array client_tables loop
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format(
      'grant select, insert, update, delete on table public.%I to authenticated',
      t
    );
  end loop;

  -- members : lecture own via RLS ; pas d'écriture client
  revoke all on table public.jovatax_beta_members from anon, authenticated;
  grant select on table public.jovatax_beta_members to authenticated;

  -- déjà durcies OPS précédent — réaffirmer
  revoke all on table public.jovatax_beta_invitations from anon, authenticated;
  revoke all on table public.jovatax_app_config from anon, authenticated;
  revoke all on table public.jovatax_legal_required_versions from anon, authenticated;
end $$;

-- ---------------------------------------------------------------------------
-- Legacy social SECURITY DEFINER : plus d'appel PostgREST client
-- (triggers internes restent appelables par le moteur Postgres owner)
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'handle_new_user',
        'notify_message_recipient',
        'prevent_client_self_certification',
        'prevent_client_xp_edit',
        'accept_friend_invitation',
        'bump_daily_streak',
        'cancel_friend_invitation',
        'decline_friend_invitation',
        'follow_user',
        'increment_xp',
        'mark_notification_read',
        'remove_friend',
        'remove_friendship',
        'respond_friend_request',
        'send_friend_invitation',
        'send_friend_request',
        'send_story_reply',
        'unfollow_user',
        'check_featured_post_limit',
        '_are_friends'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;

-- RPCs Jovatax client : authenticated only (réaffirmer après tout revoke large)
revoke all on function public.jovatax_compliance_status() from public, anon;
revoke all on function public.jovatax_beta_slot_counts() from public, anon;
revoke all on function public.jovatax_is_beta_admin(uuid) from public, anon;
revoke all on function public.jovatax_assert_business_gate() from public, anon;
revoke all on function public.jovatax_beta_invite_required() from public, anon;
revoke all on function public.jovatax_legal_compliant(uuid) from public, anon, authenticated;

grant execute on function public.jovatax_compliance_status() to authenticated;
grant execute on function public.jovatax_beta_slot_counts() to authenticated;
grant execute on function public.jovatax_is_beta_admin(uuid) to authenticated;
grant execute on function public.jovatax_assert_business_gate() to authenticated;
grant execute on function public.jovatax_beta_invite_required() to authenticated;

comment on table public.jovatax_beta_members is
  'Membres bêta ACTIVE — SELECT client own row ; écriture via redeem Edge (service_role).';
