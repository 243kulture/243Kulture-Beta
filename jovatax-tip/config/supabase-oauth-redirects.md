# JOVATAX — Supabase Auth / OAuth redirects (bêta)

Projet Beta : `kvmzriikfefgbhqsihwj` (`243kulture-Beta`).

Dashboard : [Authentication → URL Configuration](https://supabase.com/dashboard/project/kvmzriikfefgbhqsihwj/auth/url-configuration)

## STOP — agents (Management API)

Les outils MCP / tokens disponibles **ne peuvent pas** lire ni modifier Site URL / Redirect URLs (Management API → HTTP 401 sans `SUPABASE_ACCESS_TOKEN`).  
**Ne pas inventer de contournement.** Un humain doit appliquer les valeurs ci-dessous dans le Dashboard.

## Valeurs à poser (HUMAN) — recovery APK + web local

| Champ | Valeur |
|-------|--------|
| **Site URL** | `jovatax://auth/callback` (bêta APK-first) **ou** `https://<ton-domaine-beta>/` dès qu’un HTTPS existe. **Retirer** `http://localhost:3000` comme Site URL. |
| **Redirect URLs** (allowlist fermée) | Exactement : `jovatax://auth/callback`, `jovatax://**`, `http://127.0.0.1:4317/**`, `http://127.0.0.1:4317/auth/callback`, `http://127.0.0.1:43123/**`, `http://127.0.0.1:43123/auth/callback` |

Optionnel (dev web historique uniquement) : `http://localhost:3000/**` — **jamais** comme Site URL de la bêta partagée.

### Ce qu’il ne faut PAS ajouter

- Wildcards ouverts type `https://**` / `*`
- Domaines non maîtrisés
- Redirects « pour dépanner » hors allowlist ci-dessus

### Code aligné

- App native : `resetPasswordForEmail` → `jovatax://auth/callback` (`src/lib/authRedirect.js`)
- Web : `{origin}/auth/callback`
- Deep links : `src/lib/authDeepLink.js` (PKCE `code`, `token_hash`, tokens hash)

## Email auth

1. [Providers](https://supabase.com/dashboard/project/kvmzriikfefgbhqsihwj/auth/providers) → Email activé.
2. Confirmation e-mail : décider (bêta privée : souvent **ON** ; sinon documenter le risque).
3. Activer **Leaked password protection** (advisor Supabase actuellement WARN).

## OAuth social (optionnel)

Si Google / Apple / Microsoft :

1. Créer l’app chez le provider.
2. Callback Supabase : `https://kvmzriikfefgbhqsihwj.supabase.co/auth/v1/callback`
3. Ajouter le même redirect côté provider + dans Redirect URLs ci-dessus.
4. **Ne pas** déclarer OAuth « opérationnel » sans un login réel testé sur HTTPS.

## Gate invitation

- Config DB : `jovatax_app_config.beta_invite.required = true`, slots `max_testers=10`, `max_admins=1`.
- Client : `VITE_BETA_INVITE_REQUIRED=true`.
- Seed invites : `supabase/seed/beta_invitation_insert.template.sql` + `node scripts/beta-invite-hash.mjs`.

## Bloqueurs

| Item | Type |
|------|------|
| Site URL + Redirect URLs (Dashboard — Management API indisponible aux agents) | **HUMAN / STOP** |
| Providers OAuth + secrets client | HUMAN / API externe |
| Seed ≤10 invites + 1 admin | HUMAN |
| Test login réel post-deploy | HUMAN |
