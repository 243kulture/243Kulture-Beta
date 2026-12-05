# Identifiants & permissions multiplateforme (publics uniquement)

| Cible | Package / Bundle ID | Notes |
|---|---|---|
| Web / PWA | `https://…` (hosting) | Manifest `public/manifest.webmanifest` |
| iOS / iPadOS | `be.jovatax.app` | Capacitor `appId` — Team ID Apple **hors git** |
| Android | `be.jovatax.app` | Même ID — keystore **hors git** |
| Windows PWA | `id` manifest `be.jovatax.app` | Installation Edge « Applications » (HTTPS) |
| Windows Store (MSIX) | Package/Identity/Name **depuis Partner Center** | Compte contact : `Jordy.lassman@outlook.com` · PWABuilder → MSIX — **ne pas inventer** IDs ; voir `windows-store-internal-steps.md` |

## Permissions prévues (stubs — à activer au fil des features)

| Permission | iOS (`Info.plist`) | Android (`AndroidManifest`) | Motif produit |
|---|---|---|---|
| Caméra / photothèque | `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription` | `CAMERA`, lecture médias | Scan justificatif (déjà partiel Web) |
| Réseau | défaut | `INTERNET` | Supabase Auth + API |
| Notifications | plus tard | plus tard | Jovatax Alert — **pas requis** pour ouvrir la bêta |
| Biométrie | plus tard | plus tard | Optionnel post-bêta |

Textes FR stubs (à valider) :

- Caméra : « Jovatax utilise la caméra pour photographier tes justificatifs de dépenses. »
- Photos : « Jovatax accède à tes photos uniquement pour joindre un justificatif que tu choisis. »

## Secrets — JAMAIS dans Git

- Clés Apple (ASC API, `.p8`, provisioning)
- Keystore Android / mots de passe
- Publisher ID / certificats Microsoft Store (`.pfx`, `config/windows-store.env`)
- `SUPABASE_SERVICE_ROLE_KEY`, secrets Peppol / Mollie
- Codes d’invitation bêta en clair

Client autorisé : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, flags `VITE_*` publics (voir `.env.example`).
