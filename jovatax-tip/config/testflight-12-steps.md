# TestFlight — procédure exacte 12 étapes (iPhone + iPad)

**Obligatoire pour ouvrir la bêta mobile Apple.**  
Cet environnement Linux **ne peut pas** signer ni uploader un IPA. Statut iOS reste **BLOCKED** jusqu’à exécution réelle des étapes 1–12 sur un Mac.

Prérequis matériels / comptes (humain) :

- Mac avec **Xcode 16+**
- Compte **Apple Developer** (Team ID) + accès **App Store Connect**
- iPhone **et** iPad physiques (smoke)
- Build web déjà prêt : `npm ci && npm run build` + `.env` publics Supabase

App ID : `be.jovatax.app` · schéma Auth deep link : `jovatax://` · version `0.1.0`  
`TARGETED_DEVICE_FAMILY = 1,2` (iPhone + iPad) · `ITSAppUsesNonExemptEncryption = false`

---

## Les 12 étapes

1. **Sur le Mac**, cloner / pull la branche `cursor/jovatax-ops-readiness-final` (ou la branche bêta courante), puis :
   ```bash
   npm ci
   cp .env.example .env   # renseigner VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY + VITE_BETA_INVITE_REQUIRED=true
   npm run build
   npx cap sync ios
   npx cap open ios
   ```

2. **App Store Connect** → **My Apps** → créer l’app si absente :
   - Bundle ID : `be.jovatax.app`
   - Nom : **Jovatax**
   - SKU libre (ex. `jovatax-beta-001`)
   - Plateformes : iOS (couvre iPhone + iPad)

3. Dans **Xcode** → target **App** → **Signing & Capabilities** :
   - Team = ton Apple Developer Team
   - **Automatically manage signing** ON
   - Bundle Identifier = `be.jovatax.app` (ne pas changer)

4. Vérifier **Deployment Target ≥ 15.0**, destinations **iPhone + iPad**, orientations iPad portrait/paysage déjà dans `Info.plist`.

5. Brancher un **iPhone** (ou simulateur) → **Product → Run** : smoke login admin `243kulture@gmail.com` (mot de passe connu hors chat). Corriger uniquement si crash shell (ne pas toucher moteurs fiscaux).

6. **Product → Archive** (scheme Release, Any iOS Device / Generic).

7. Organizer → **Distribute App** → **App Store Connect** → **Upload** (options par défaut OK ; export compliance déjà `ITSAppUsesNonExemptEncryption=false`).

8. App Store Connect → build → attendre traitement (**Processing** → prêt TestFlight, souvent 5–30 min).

9. **TestFlight** → **Internal Testing** :
   - Créer un groupe (ex. `Jovatax Private Beta`)
   - Ajouter le build `0.1.0` (build number `1` ou suivant)
   - Ajouter testeurs Internal via **Apple ID réels** uniquement (pas d’e-mails inventés)

10. Sur **iPhone** et **iPad** : installer via l’app **TestFlight** → ouvrir Jovatax → login / redeem (si testeur INVITED) → smoke dashboard + une écriture si `dataWriteAllowed`.

11. **Supabase Auth → URL Configuration** : ajouter redirect `jovatax://**` (en plus de l’origine HTTPS Web). Ne pas retirer les redirects Web.

12. **Ne pas** soumettre **App Review / production**. La bêta privée = Internal Testing seulement. Quand un build signé + install device est prouvé, on pourra passer iOS de BLOCKED → READY (preuve = capture TestFlight + device).

---

## Rollback Apple

- Désactiver le groupe Internal Testing ou retirer le build.
- Ne pas delete l’app ASC sauf décision humaine explicite.
- Revenir au build précédent dans TestFlight si régression.

## Risques

- Absence de Mac / Team → **BLOCKED** (non contournable ici).
- Mauvais Bundle ID / Team mismatch → archive rejetée.
- Redirect Auth oublié → session cassée après OAuth/magic (email-password OK si pas de deep link).
