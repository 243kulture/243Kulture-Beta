# Android APK sideload — étapes courtes (sans Play)

**Package :** `be.jovatax.app`  
**Branche :** `cursor/jovatax-android-apk-sideload`  
**Play Store :** non requis · distribution gratuite aux testeurs

## Owner (Windows + JDK 21)

```powershell
git checkout cursor/jovatax-android-apk-sideload
npm.cmd ci
powershell -ExecutionPolicy Bypass -File .\scripts\windows-sign-sideload-apk.ps1 -WriteKeystoreProperties
```

APK signé :

`android\app\build\outputs\apk\release\app-release.apk`

Keystore attendu : `C:\Users\jordy\jovatax-upload.keystore` · alias `jovatax`  
Fichier local gitignoré : `android/keystore.properties` (depuis `keystore.properties.example`).

Guides FR : `docs/android-apk-sideload-owner.md` · `docs/android-apk-sideload-testers.md`

## Cloud / CI

Sans le keystore Windows de l’owner → **pas de signature** ici.  
Un APK unsigned éventuel n’est **pas** installable tel quel ; l’humain signe sur Windows.
