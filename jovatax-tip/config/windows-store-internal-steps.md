# Microsoft Store — Internal Testing (Windows PWA → MSIX)

**Ne pas publier en Production.** Aucun Publisher ID / certificat inventé. Secrets **hors Git**.

App : **Jovatax** · version produit `0.1.0` · MSIX `0.1.0.0` · identité web `be.jovatax.app`  
Chemin packaging : **PWA HTTPS + PWABuilder → MSIX** (pas Electron — app déjà Vite/Capacitor/PWA).  
Compte Microsoft / Partner Center (contact) : **Jordy.lassman@outlook.com** — e-mail de connexion / Internal Testing uniquement. **Pas de mot de passe ici.** Publisher ID / Package ID / certificats : **uniquement** depuis Partner Center Product Identity (ne pas inventer).

Réf. templates : [`windows-store.pwabuilder.template.json`](./windows-store.pwabuilder.template.json) · [`windows-store.env.example`](./windows-store.env.example)

---

## Prérequis code (déjà préparés sur la branche)

| Check | Commande / preuve |
|-------|-------------------|
| Build PWA | `npm ci && npm run build` → `dist/` contient `manifest.webmanifest`, `sw.js`, `icons/` |
| Validation PWA | `npm run windows:validate` |
| Manifest | name/short_name **Jovatax**, id `be.jovatax.app`, theme `#F4F5F7`, display standalone |
| SW | `public/sw.js` enregistré via `registerWebServiceWorker()` (HTTPS / localhost) |
| Responsive | breakpoints `md`/`lg` + nav desktop (tablette/desktop) |
| Secrets | `.gitignore` ignore `*.msix*`, `*.appx*`, `*.pfx`, `config/windows-store.env` |

---

## Étapes humaines (Partner Center + HTTPS)

### A — Hébergement HTTPS (bloquant PWA + Auth)

1. Choisir **ton** domaine / hébergeur (ne pas inventer d’URL).
2. Build avec env publics (voir `.env.example`) :
   ```bash
   npm ci && npm run build
   ```
3. Déployer le contenu de `dist/` en **HTTPS**.
4. Supabase → Authentication → URL Configuration :
   - Site URL = `https://<TON_DOMAINE>/`
   - Redirect URLs = `https://<TON_DOMAINE>/**` (+ `jovatax://**` pour mobile)
5. Smoke navigateur : login admin / redeem testeur si ACTIVE.

Sans HTTPS réel : **install Edge + packaging PWABuilder = BLOCKED**.

### B — Compte Microsoft Partner Center

6. Se connecter à [Partner Center](https://partner.microsoft.com/) avec **Jordy.lassman@outlook.com** (compte Microsoft / Outlook fourni). Compléter l’inscription développeur si demandée (humain — payant si requis). **Ne pas coller de mot de passe dans le repo / chat.**
7. Créer une app / produit **Jovatax** (Windows) — **piste Internal Testing uniquement**.
8. Product Management → **Product Identity** — noter (hors chat / hors git) :
   - Package/Identity/Name → `JOVATAX_MS_PACKAGE_ID`
   - Package/Identity/Publisher (`CN=…`) → `JOVATAX_MS_PUBLISHER_CN`
   - Publisher display name → `JOVATAX_MS_PUBLISHER_DISPLAY_NAME`
9. Copier `config/windows-store.env.example` → `config/windows-store.env` et renseigner URL + IDs réels (valeurs lues dans Partner Center, jamais inventées).

### C — Générer le package MSIX (PWABuilder)

**Option 1 — Script repo (recommandé une fois env rempli)**

```bash
npm run windows:validate
npm run windows:msix
# Sortie locale : windows-store-out/Jovatax_*_pwabuilder.zip (gitignoré)
```

**Option 2 — UI PWABuilder**

1. Ouvrir [https://www.pwabuilder.com/](https://www.pwabuilder.com/)
2. Coller l’URL HTTPS de la PWA → Start
3. Corriger tout avertissement manifest/SW bloquant si listé
4. Package for stores → **Windows** → renseigner Package ID / Publisher / Display name (Partner Center)
5. Download ZIP (`.msixbundle` + sideload)

### D — Internal Testing (pas Production)

10. Partner Center → Packages → upload le `.msixbundle` généré.
11. Remplir fiches Store minimales Internal (nom **Jovatax**, description FR courte, captures desktop — tes captures réelles).
12. Créer / ouvrir le ring **Internal Testing** (ou Flight) → ajouter Microsoft accounts testeurs **réels** (au minimum **Jordy.lassman@outlook.com** comme compte propriétaire / testeur interne).
13. Testeurs installent via Store lien Internal / Microsoft Store app.
14. Smoke Windows : login même compte Auth → écriture → responsive fenêtre redimensionnée.
15. **Ne pas** soumettre / publier **Production**.

### E — Contournement temporaire (sans Store)

Si Partner Center pas prêt : Edge → ouvrir URL HTTPS → **Installer cette application** (PWA). Utile pour smoke bêta ; **≠** Internal Testing Store.

---

## Auth / bêta — rappels

- Client : `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` + `VITE_BETA_INVITE_REQUIRED=true`
- Redirects Auth **doivent** inclure l’origine HTTPS Windows (même origine que la PWA hébergée)
- Pas de domaine inventé dans le repo
- Codes d’invitation : hors bande uniquement

---

## Rollback

- Retirer le package / flight Internal dans Partner Center
- Redeploy `dist/` précédent sur HTTPS si régression web
- Garder les IDs Product Identity stables (ne pas régénérer Publisher à la légère)

---

## Ce que cet agent ne fait pas

- Inventer Publisher ID / Package ID / certificats
- Committer `.msix` / `.env` Partner Center
- Publier Production
- Modifier moteurs fiscaux / KB
- Modifier scripts keystore Android
