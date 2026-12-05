# JOVATAX — HTTPS deploy checklist (bêta privée)

**Ne pas ouvrir en production publique.** Cible : HTTPS privé pour ≤10 testeurs + 1 admin.

## Prérequis code

- [ ] `npm ci && npm test && npm run lint && npm run typecheck && npm run build`
- [ ] Branch validée (ex. `cursor/jovatax-beta-e2e-verify` ou `cursor/jovatax-beta-final-prep`)
- [ ] `.env` **jamais** commit ; vars runtime côté hébergeur seulement

## Hébergeur (choisir un)

### Vercel
1. [Dashboard Vercel](https://vercel.com/dashboard) → New Project → importer le repo.
2. Framework preset : Vite. Build : `npm run build`. Output : `dist`.
3. Env : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_BETA_INVITE_REQUIRED=true`, `VITE_MOLLIE_READY=false` (tant que Mollie non prouvé).
4. Domaine custom HTTPS → noter l’URL canonique `https://…`.

### Netlify
1. [Netlify](https://app.netlify.com/) → Add site → build `npm run build`, publish `dist`.
2. Même set d’env que Vercel.
3. HTTPS automatique ; noter l’URL.

### Cloudflare Pages
1. [Cloudflare Pages](https://dash.cloudflare.com/) → Create → connect repo.
2. Build command `npm run build`, output `dist`.
3. Env Variables (Production) = mêmes clés Vite.

## Après le premier deploy HTTPS

1. Copier l’URL `https://…` (sans slash final).
2. Configurer Supabase Auth redirects (voir `config/supabase-oauth-redirects.md`).
3. Smoke : ouvrir l’URL → écran login / invite → pas d’erreur console fatale.
4. **Ne pas** mettre `VITE_MOLLIE_READY=true` / `VITE_PEPPOL_EDGE_ENABLED=true` / `VITE_EMAIL_SEND_READY=true` sans preuves live.

## Bloqueurs

| Item | Type |
|------|------|
| Compte + domaine hébergeur | HUMAN |
| Secrets `.env` production | HUMAN |
| DNS / certificat | HUMAN / hébergeur |
| Validation avocat CGU sur URL publique | HUMAN / professionnel |
