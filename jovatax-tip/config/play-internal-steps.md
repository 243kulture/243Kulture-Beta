# Google Play Internal Testing — procédure (Android phone + tablette)

**Ne pas publier en production.** Keystore **hors Git / hors chat**.

App ID : `be.jovatax.app` · `versionName 0.1.0` · `versionCode 1`  
Même AAB pour téléphone et tablette (`supports-screens` large/xlarge, `resizeableActivity=true`).

## Étapes humaines

1. Créer / ouvrir **Google Play Console** → app `be.jovatax.app` (si absente).
2. Sur machine locale (jamais commit) :
   ```bash
   keytool -genkey -v -keystore ~/jovatax-upload.keystore -alias jovatax \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
3. Configurer `signingConfigs.release` dans `android/app/build.gradle` **localement** (ou CI secrets) avec `storeFile` / `storePassword` / `keyAlias` / `keyPassword` — **ne pas commit**.
4. Build :
   ```bash
   npm ci && npm run build
   npx cap sync android
   cd android && ./gradlew bundleRelease
   # Sortie : android/app/build/outputs/bundle/release/app-release.aab
   ```
5. Play Console → **Testing → Internal testing** → Create release → upload AAB signé.
6. Ajouter e-mails testeurs **réels** (liste privée) — pas de faux comptes.
7. Copier le lien opt-in Internal → les testeurs installent via Play Store (piste interne).
8. Smoke téléphone + tablette Android : login / redeem / écriture si ACTIVE.
9. **Ne pas** promouvoir Production.

## Sideload debug (sans Play)

```bash
npm run cap:android:apk
# android/app/build/outputs/apk/debug/app-debug.apk
```

## Rollback

- Halt track Internal / retirer testeurs.
- Garder le keystore upload en lieu sûr (perte = impossible de mettre à jour l’app).
