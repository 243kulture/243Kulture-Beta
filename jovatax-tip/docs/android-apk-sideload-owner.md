# Jovatax — APK sideload privé (owner / Windows)

**Branche :** `cursor/jovatax-android-apk-sideload`  
**Package :** `be.jovatax.app` · `versionCode 1` · `versionName 0.1.0`  
**But :** distribuer gratuitement un APK signé à ~10 testeurs **sans Google Play**.  
**Play Console :** **non requis**.

> Secrets : ne jamais coller mots de passe keystore, service role, ni codes d’invitation en clair dans le chat / Git / tickets.

---

## Prérequis Windows

| Outil | Détail |
|-------|--------|
| JDK 21 | Temurin 21 — `java` et `keytool` sur PATH |
| Node 22+ / npm | `npm.cmd` disponible |
| Android SDK | Android Studio ou cmdline-tools (`ANDROID_HOME`) |
| Keystore existant | `C:\Users\jordy\jovatax-upload.keystore` · alias `jovatax` |

**Ne pas** régénérer le keystore s’il existe déjà.

---

## Build + signature (une commande)

Depuis la racine du repo cloné :

```powershell
cd C:\Users\jordy\Desktop\jovatax   # adapter le chemin local
git fetch origin
git checkout cursor/jovatax-android-apk-sideload
git pull origin cursor/jovatax-android-apk-sideload
npm.cmd ci
powershell -ExecutionPolicy Bypass -File .\scripts\windows-sign-sideload-apk.ps1
```

Si `android\keystore.properties` n’existe pas encore :

```powershell
# Option A — SecureString (recommandé) : le script écrit le fichier localement, sans logger les mots de passe
powershell -ExecutionPolicy Bypass -File .\scripts\windows-sign-sideload-apk.ps1 -WriteKeystoreProperties

# Option B — Notepad
Copy-Item android\keystore.properties.example android\keystore.properties
notepad android\keystore.properties
# Remplacer uniquement ***REPLACE*** pour storePassword et keyPassword
powershell -ExecutionPolicy Bypass -File .\scripts\windows-sign-sideload-apk.ps1
```

### Sortie attendue

```text
android\app\build\outputs\apk\release\app-release.apk
```

Le script vérifie Java 21, le fichier keystore, l’alias (`keytool -list` interactif), lance `npm.cmd run cap:android:apk` (`assembleRelease`), puis `apksigner` / `jarsigner`.

---

## Commandes npm utiles

```bash
npm run cap:android:apk         # assembleRelease (sideload)
npm run cap:android:apk:debug   # assembleDebug (dev uniquement)
npm run cap:android:aab         # AAB (optionnel ; Play non requis pour cette bêta)
```

Sans `android/keystore.properties` : l’APK release est **non signé** → non installable tant qu’il n’est pas signé sur Windows.

---

## Distribution aux testeurs (~10)

1. Copier l’APK signé vers un canal privé (Drive / OneDrive / lien à durée limitée — **pas** un dépôt public Git).
2. Envoyer aussi `docs/android-apk-sideload-testers.md` (guide installation).
3. Rappeler l’invitation bêta (code / lien) **hors Git**, sans coller de secrets dans des tickets publics.
4. Demander confirmation d’install + premier login.

---

## Interdits

- Commit de `*.keystore`, `android/keystore.properties`, mots de passe
- Publication Play Production
- Régénérer le keystore « pour tester »
- Afficher / logger les mots de passe dans le terminal scripté (le script utilise SecureString / prompts interactifs)
