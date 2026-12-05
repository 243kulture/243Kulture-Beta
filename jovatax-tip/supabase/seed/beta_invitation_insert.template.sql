-- Template : invitation PRIVATE BETA V0.1 (SQL Editor Supabase).
-- Capacité : max 10 role=tester + 1 role=admin (INVITED/ACTIVE). DISABLED ne consomme pas de slot.
-- 1) Générer le hash : node scripts/beta-invite-hash.mjs "CODE-SECRET-LIVRE-PAR-EMAIL"
-- 2) Remplacer <EMAIL>, <HASH_SHA256>, et éventuellement role ('tester' | 'admin').
-- Ne jamais stocker le code en clair en base.

insert into public.jovatax_beta_invitations (email, token_hash, expires_at, role, status)
values (
  '<EMAIL>',
  '<HASH_SHA256>',
  (now() + interval '30 days'),
  'tester', -- ou 'admin' (1 seul slot admin)
  'INVITED'
);

-- Vérifier les places restantes :
-- select public.jovatax_beta_slot_counts();

-- Désactiver une invitation (libère le slot si elle n'était pas encore ACTIVE… en fait
-- DISABLED retire la place du compteur INVITED/ACTIVE) :
-- update public.jovatax_beta_invitations set status = 'DISABLED', revoked_at = now() where id = '<UUID>';
