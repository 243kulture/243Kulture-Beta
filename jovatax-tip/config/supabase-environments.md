# Séparation des environnements Supabase (Jovatax)

| Environnement | Usage | Projet Supabase |
|---|---|---|
| **DEV local** | `npm run dev`, `.env` personnel | Partagé ou clone local `supabase start` |
| **BÊTA PRIVÉE** | Testeurs invités | Projet dédié `jovatax-beta` recommandé (actuellement partagé `243kulture-Beta`) |
| **PROD** | Après bêta | Nouveau projet EU, migrations identiques, secrets distincts |

## Secrets (jamais dans le client Vite)

- `SUPABASE_SERVICE_ROLE_KEY` — Edge Functions uniquement
- `MOLLIE_API_KEY` — Edge Functions `mollie-*` uniquement
- `MOLLIE_WEBHOOK_URL` — URL publique de `mollie-webhook`

## Client (`.env`)

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_MOLLIE_READY=true` seulement après webhook validé en bêta
