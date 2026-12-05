# Commandes exactes — builds bêta Jovatax (ne pas auto-publier)

Prérequis communs : Node 22+, `npm install`, `.env` avec `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (publics).

App ID : `be.jovatax.app` · schéma : `jovatax://` · version alignée `0.1.0`.

---

## 1. Web / PWA (base de tous les shells)

```bash
npm run build
npm run preview   # http://127.0.0.1:4317 — vérif locale
```

Déployer `dist/` sur **HTTPS** (origine unique Auth). Sans HTTPS, Edge n’installe pas la PWA.

Artefacts attendus dans `dist/` : `index.html`, `manifest.webmanifest`, `sw.js`, `icons/*`.

---

## 2. Windows PWA (Edge) + Microsoft Store Internal

### 2a — Install Edge (sans Store)

1. Ouvrir l’URL HTTPS déployée dans **Microsoft Edge**.
2. Icône install « … » → **Applications** → **Installer cette application** (ou barre d’adresse → Installer).
3. Lancer depuis le menu Démarrer → vérifier login email/mot de passe = même compte Web.

BLOCKED externe : hébergement HTTPS manquant côté ops (pas un secret store).

### 2b — Microsoft Store Internal Testing (PWABuilder → MSIX)

Procédure complète : [`config/windows-store-internal-steps.md`](./windows-store-internal-steps.md).

```bash
npm run build
npm run windows:validate          # vérifie dist/ PWA
# Après HTTPS + IDs Partner Center dans config/windows-store.env (gitignoré) :
npm run windows:msix              # ZIP MSIX via PWABuilder API → windows-store-out/
```

**Ne pas** publier Production. Sans URL HTTPS réelle + Product Identity Partner Center → génération MSIX **BLOCKED** (volontaire).

---

## 3. Android phone + tablette (même APK/AAB)

### Release sideload signé (sans compte Play) — recommandé pour ~10 testeurs

Procédure : [`config/android-apk-sideload-steps.md`](./android-apk-sideload-steps.md) · guides FR `docs/android-apk-sideload-owner.md` / `docs/android-apk-sideload-testers.md`.

```powershell
# Windows + JDK 21 + keystore local (jamais git)
powershell -ExecutionPolicy Bypass -File .\scripts\windows-sign-sideload-apk.ps1
# APK signé : android\app\build\outputs\apk\release\app-release.apk
```

```bash
# Équivalent npm (nécessite android/keystore.properties local pour signature)
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
npm run cap:android:apk
# APK : android/app/build/outputs/apk/release/app-release.apk
```

### Debug local (dev)

```bash
npm run cap:android:apk:debug
# APK : android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Même binaire pour téléphone et tablette (`supports-screens` large/xlarge + `resizeableActivity`).

### Play Internal testing (optionnel — compte Google Play Console)

Procédure détaillée : [`config/play-internal-steps.md`](./play-internal-steps.md).

```bash
# Keystore LOCAL uniquement (jamais git) — voir play-internal-steps.md
npm run cap:android:aab
# AAB : android/app/build/outputs/bundle/release/app-release.aab
```

**Non requis** pour la distribution sideload gratuite. Ne pas publier production.

---

## 4. iOS (iPhone) + iPadOS (même cible `1,2`) — OBLIGATOIRE bêta

**Requis :** macOS + Xcode 16+, Apple Developer Team (compte).

Procédure complète **12 étapes** : [`config/testflight-12-steps.md`](./testflight-12-steps.md).

```bash
npm run build && npx cap sync ios && npx cap open ios
```

`Info.plist` : `ITSAppUsesNonExemptEncryption=false`, orientations iPad, URL scheme `jovatax`.  
`TARGETED_DEVICE_FAMILY = 1,2`.

**BLOCKED** sans Mac/Xcode/Team + build signé installé device. Linux ne produit pas d’`.ipa`.

---

## 5. Sync Capacitor après chaque changement UI

```bash
npm run cap:sync
```

---

## 6. Interdits

- Commit de `.keystore`, `.p8`, `google-services.json`, `GoogleService-Info.plist`, provisioning.
- Auto-publish App Store / Play production.
- Faux e-mails testeurs / faux comptes Auth.
- Modifier `src/engine/engines/*` pour du packaging.
