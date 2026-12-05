# Sécurité tip — SECURITY DEFINER & tables 0-policy

**Scope :** tip Jovatax mémoire/sync — documentation Phase 7.  
**Ne pas** activer leaked-password depuis le tip (Dashboard = HUMAN).  
**Ne pas** élargir policies client.

## Tables RLS enabled, 0 policies (deny-all volontaire)

| Table | Accès client | Voie légitime |
|-------|--------------|---------------|
| `jovatax_app_config` | Aucun (revoke + RLS) | RPC SECURITY DEFINER |
| `jovatax_beta_invitations` | Aucun | `jovatax_redeem_invitation` / service_role |
| `jovatax_legal_required_versions` | Aucun | RPC SECURITY DEFINER |
| `jovatax_app_version_policy` (draft) | Aucun | `jovatax_get_app_version_policy()` |

Migration tip draft : `20261130121000_jovatax_security_explicit_deny_docs.sql` (commentaires + revoke, **pas** de SELECT client nouveau).

## Sync & authz

- Realtime et upserts filtrent `user_id = auth.uid()` via RLS existantes.
- Aucune policy nouvelle sur invoices/expenses/documents/profiles.
- File offline rejoue sous la session courante — échec RLS = pas de contournement.

## SECURITY DEFINER

Surface historique (gates légaux, redeem, plans, compliance). Tip sync n’ajoute qu’**une** RPC lecture version (`jovatax_get_app_version_policy`) avec `search_path = public` et `GRANT EXECUTE` à `authenticated` uniquement.

## HUMAN Dashboard (non exécuté)

- Activer leaked password protection.
- Vérifier Site URL / Redirect allowlist / JWT expiry.
Voir checklist human dédiée.
