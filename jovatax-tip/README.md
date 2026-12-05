# jovatax — ta compta, sans compta

**Jovatax PRIVATE BETA V0.1** — accès sur invitation (10 testeurs externes + 1 admin). Peppol reste EXPERIMENTAL / SANDBOX BLOCKED. Profils A_VENIR : disponible prochainement.

Application comptable et fiscale pour la Belgique (indépendants, déclarants simplifiés, propriétaires).

## Lancer en local (Web)

```bash
npm install
cp .env.example .env   # VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY (publics)
npm run dev        # http://localhost:4317
npm test           # vitest
npm run lint       # oxlint
npm run typecheck  # tsc
npm run build
# Preuve multi-compte (Auth + invite + mémoire + RLS) — variables E2E_COMPTES_* requises :
# npm run test:e2e:comptes
```

Avec Supabase configuré : auth email/mot de passe **réelle** et persistance (jamais de succès Auth simulé). Sans `.env` : mode local **vierge** hors-compte (pas de session Auth). Un jeu d’exemple reste optionnel derrière un lien secondaire.

Onboarding court : particulier · propriétaire · indépendant · multi (reprise d’étape). Accueil particulier = 4 piliers (finances, immobilier, impôts, copilote).

## Multiplateforme (bêta)

- **Web** : chemin principal READY.
- **Android** : sideload privé sans Play — `npm run cap:android:apk` (`assembleRelease`) + `scripts/windows-sign-sideload-apk.ps1` (JDK 21, keystore local). Guides : `docs/android-apk-sideload-owner.md` / `docs/android-apk-sideload-testers.md`. Play Internal optionnel (`cap:android:aab`).
- **iOS / iPadOS** : `npm run cap:ios` sur Mac + Team Apple → TestFlight interne (BLOCKED sans compte/Mac).
- **Windows** : PWA (`manifest.webmanifest` + `sw.js`) — Edge sur URL HTTPS ; Store Internal = PWABuilder → MSIX (`config/windows-store-internal-steps.md`). Compte Partner Center contact : `Jordy.lassman@outlook.com` (pas de mot de passe / Publisher ID inventé).
- Commandes exactes : `config/beta-build-commands.md`.
- IDs / permissions : `config/multiplatform-ids.md`.

```bash
npm run windows:validate   # build + check PWA dist pour Store
# npm run windows:msix     # après HTTPS + IDs Partner Center dans config/windows-store.env
```

Secrets Apple / Google / Microsoft Store / keystore / service role : **jamais** dans Git. **Ne pas** auto-publier les stores (surtout pas Production).

## PRIVATE BETA — invitations

```bash
node scripts/beta-invite-hash.mjs "CODE-SECRET"
# SQL : supabase/seed/beta_invitation_insert.template.sql
# Compteur : select public.jovatax_beta_slot_counts();
# Simulation locale ADMIN+TESTER_01..10 (pas de PII) :
node scripts/beta-local-sim.mjs
node scripts/beta-local-sim.mjs --sql
```

États invitation : **INVITED** / **ACTIVE** / **DISABLED**. Feedback testeur lisible par l’admin (owner).

## Contenu du dépôt

- `src/jovatax-app.jsx` — l'application (React + Tailwind + lucide-react).
- `src/ui/BetaModeBar.jsx` / `TesterFeedbackSheet.jsx` — bandeau BETA + feedback.
- `src/legal/betaSlots.js` — capacité 10+1.
- `src/peppol/` — pipeline Peppol (émission sandbox **BLOCKED**).
- `src/engine/` — moteurs déterministes (IA ne calcule jamais d'impôt).
- `src/engine/chat/` — assistant à intentions + mémoire Premium (`assistantMemory`, `premiumAutonomy`, phases d'action).
- `src/data/assistantStore.js` — persistance mémoire/threads (RLS).
- `android/` / `ios/` — shells Capacitor (même `dist/`).

## Limites PRIVATE BETA V0.1

- Peppol : **EXPERIMENTAL / SANDBOX BLOCKED**.
- Profils A_VENIR : **disponible prochainement**.
- Capacité stricte : 10 testeurs + 1 admin.
- Stores natifs : PARTIAL (scaffold) — la bêta n’est **pas** bloquée sur App Store.
- Dépenses → écriture : **écriture proposée (brouillon) — non postée** (`prepareDraftJournalEntry`, `postingId: null`, pas de ledger durable).
