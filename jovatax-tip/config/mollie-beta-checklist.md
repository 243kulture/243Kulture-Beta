# JOVATAX — Mollie prep (bêta privée) — **pas encore live**

Code prêt (`mollie-create-checkout`, `mollie-webhook`, catalogue 8.99 / 29 / 119).  
**Statut runtime : BLOCKED** tant que secrets + prix + webhook n’ont pas été prouvés.

## Dashboard Mollie

1. [Mollie Dashboard](https://my.mollie.com/dashboard) → mode **test** d’abord.
2. Créer 3 prix / montants mensuels EUR :
   - Standard **8.99**
   - Standard Plus **29.00**
   - Pro+ **119.00**
3. Noter les IDs prix (si utilisés) → secrets Edge `MOLLIE_PRICE_STANDARD`, `MOLLIE_PRICE_STANDARD_PLUS`, `MOLLIE_PRICE_PRO_PLUS`.
4. API key **test** → secret Edge `MOLLIE_API_KEY` (jamais `VITE_`).

## Supabase Edge

1. [Edge Functions](https://supabase.com/dashboard/project/kvmzriikfefgbhqsihwj/functions) — redeploy :
   - `mollie-create-checkout`
   - `mollie-webhook`
   - `delete-account` (si modifié)
2. Secrets (Dashboard → Edge Functions → Secrets) :
   - `MOLLIE_API_KEY`
   - `MOLLIE_WEBHOOK_URL=https://kvmzriikfefgbhqsihwj.supabase.co/functions/v1/mollie-webhook`
   - optionnel `MOLLIE_PRICE_*`
3. Webhook Mollie pointant vers `MOLLIE_WEBHOOK_URL`.

## Front (après preuve)

1. Payer en **test** un checkout Standard → profil `plan_source=mollie`, plan payant.
2. Seulement alors : `VITE_MOLLIE_READY=true` sur l’hébergeur HTTPS.
3. Sans cette preuve : laisser `false` (UI montre « À CONFIGURER », aucun faux unlock).

## Ne pas faire

- Activer Premium via toggle client / `demo_toggle`.
- Committer la clé Mollie.
- Passer en live mode avant fin de bêta privée.

## Bloqueurs

| Item | Type |
|------|------|
| Compte Mollie + 3 prix | HUMAN |
| Secrets Edge + redeploy | HUMAN |
| Webhook test payé → plan | HUMAN / API |
| Mentions légales / precontractuel | HUMAN / avocat |
