# Corpus moteur — location plateforme (Airbnb / Booking) — SPF Finances

**Exposition :** `engine_only` · **jamais** source IA client-facing · `clientFacing = false`

## Sources officielles (SPF)

| Id corpus | URL / doc | Rôle |
|-----------|-----------|------|
| SPF_AIRBNB_PLATFORM | https://fin.belgium.be/fr/particuliers/declaration-impot/revenus/location-plateforme-ligne-airbnb-booking | Arbre décisionnel plateforme, cadres III / VII / XV, TVA meublé |
| SPF_LOCATION_PARTICULIER | https://fin.belgium.be/fr/particuliers/habitation/louer-donner-location/revenus-locatifs/particulier | Codes 1106/2106, 1156/2156, 1200/2200 ; forfaits meubles 40 % / 50 % ; taux 30 % / 33 % ; RC × coef × 1,4 |
| SPF_DECL_PART2_2026 | https://fin.belgium.be/sites/default/files/media/documents/explications-partie-2-2026.pdf | Économie collaborative EI 2026 (revenus 2025) : plafond brut 7.700 € (2025) / 7.460 € (2024) ; agrégation location+services au cadre XV collab |

## Règle produit

- Aucun taux inventé hors paramètres publiés SPF (ou syllabus déjà en KB).
- Profil incomplet → `MISSING_INFORMATION` / `ESTIMATE` / `ACCOUNTANT_REQUIRED`.
- Chemins `media/jovatax-airbnb-spf-sources/` exclus du sanitizer chat client.

## Régional (WL / VL / BXL)

Voir [`regional-tourism-extract.md`](./regional-tourism-extract.md).

**Gaps assumés :** extrait SPI/casier + permis/attestation urbanisme communaux — jamais inventés ; gates `MISSING` / `ACCOUNTANT_REQUIRED`.
