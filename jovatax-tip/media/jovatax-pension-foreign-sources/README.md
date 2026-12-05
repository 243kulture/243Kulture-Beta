# Corpus moteur — pension / revenus étrangers / RC / filing lookup / Airbnb SPF align

**Exposition :** `engine_only` · **jamais** source IA client-facing · `clientFacing = false`  
**Date ingest :** 2026-11-24 (Europe/Brussels)  
**Règle :** tip-only wiring ; **aucun** chiffre inventé hors pages officielles ci-dessous ; honesty `ESTIMATE` / `MISSING` / `ACCOUNTANT_REQUIRED`

## Index sources (URLs fetchées)

| Id corpus (proposé tip) | URL | Fichier extract | Profils |
|-------------------------|-----|-----------------|---------|
| `MYPENSION_BE` | https://www.mypension.be/fr | `mypension-extract.md` | `retraite` |
| `SPF_PENSION_DECLARATION` | https://fin.belgium.be/fr/particuliers/declaration-impot/situation-personnelle/pensionnes/declaration | `spf-pension-extract.md` | `retraite` |
| `SPF_PENSION_IMPOTS` | https://fin.belgium.be/fr/particuliers/declaration-impot/situation-personnelle/pensionnes/impots | `spf-pension-extract.md` | `retraite` |
| `SPF_FOREIGN_INCOME_HUB` | https://fin.belgium.be/fr/particuliers/international/revenus-comptes-etrangers | `spf-foreign-income-extract.md` | `revenus_etrangers` |
| `SPF_FOREIGN_INCOME` | https://fin.belgium.be/fr/particuliers/international/revenus-comptes-etrangers/revenus | `spf-foreign-income-extract.md` | `revenus_etrangers` |
| `SPF_FOREIGN_ACCOUNTS` | https://fin.belgium.be/fr/particuliers/international/revenus-comptes-etrangers/comptes | `spf-foreign-income-extract.md` | `revenus_etrangers` |
| `SPF_TOB_FOREIGN` | https://fin.belgium.be/fr/particuliers/international/revenus-comptes-etrangers/taxe-operations-bourse | `spf-foreign-income-extract.md` | `revenus_etrangers` / mobilier |
| `SPF_LIVE_WORK_ABROAD` | https://fin.belgium.be/fr/particuliers/international/habiter-travailler-belgique-etranger | `spf-live-work-abroad-extract.md` | `revenus_etrangers` |
| `SPF_LIVE_WORK_EU` | https://fin.belgium.be/fr/particuliers/international/habiter-travailler-belgique-etranger/differents-etats-membres-ue | `spf-live-work-abroad-extract.md` | `revenus_etrangers` |
| `SPF_IMPATRIES` | https://fin.belgium.be/fr/particuliers/international/habiter-travailler-belgique-etranger/chercheurs-contribuables-impatries | `spf-live-work-abroad-extract.md` | `revenus_etrangers` |
| `SPF_BIZTAX` | https://finances.belgium.be/fr/E-services/biztax | `biztax-ejustice-extract.md` | filing société / IPM / INR-soc (**BLOCKED**) |
| `EJUSTICE_MB` | https://www.ejustice.just.fgov.be/cgi/welcome.pl | `biztax-ejustice-extract.md` | lookup Journal officiel (**pas filing**) |
| `SPF_AIRBNB_PLATFORM` | https://fin.belgium.be/fr/particuliers/declaration-impot/revenus/location-plateforme-ligne-airbnb-booking | `spf-airbnb-align-extract.md` + **align** [`../jovatax-airbnb-spf-sources/`](../jovatax-airbnb-spf-sources/) | `immobilier` / plateforme |
| `SPF_RC_HUB` | https://fin.belgium.be/fr/particuliers/habitation/revenu-cadastral | `spf-revenu-cadastral-extract.md` | `immobilier` / propriétaire |
| `SPF_RC_DEFINITION` | https://fin.belgium.be/fr/particuliers/habitation/revenu-cadastral/definition-usage | `spf-revenu-cadastral-extract.md` | `immobilier` |
| `SPF_RC_ETRANGER` | https://fin.belgium.be/fr/particuliers/habitation/revenu-cadastral/etranger | `spf-revenu-cadastral-extract.md` | `immobilier` + `revenus_etrangers` |
| `SPF_DECL_PART1_BXL_2026` | https://fin.belgium.be/sites/default/files/media/documents/explications-partie-1-bxl-2026.pdf | `spf-pension-extract.md` (Cadre V) | `retraite` (codes fiche) |

## Fichiers du pack

| Fichier | Rôle |
|---------|------|
| `README.md` | Cet index · engine-only |
| `spf-pension-extract.md` | Pension BE / étrangère · Cadre V · honesty |
| `mypension-extract.md` | Portail mypension.be (limites fetch) |
| `spf-foreign-income-extract.md` | Revenus / comptes / TOB étrangers |
| `spf-live-work-abroad-extract.md` | Habiter-travailler · UE · impatriés |
| `biztax-ejustice-extract.md` | Biztax filing BLOCKED · ejustice lookup |
| `spf-airbnb-align-extract.md` | Snapshot SPF Airbnb + align tip JV-59 |
| `spf-revenu-cadastral-extract.md` | RC définition · coef SPF · RC étranger |
| `mapping-plan-tip-wiring.md` | Plan câblage tip (situations → PARTIAL + gaps) |

## Règle produit (comme ISOC / Airbnb)

- Corpus **jamais** exposé au chat client ; sanitizer doit exclure `media/jovatax-pension-foreign-sources` + ids `SPF_PENSION_` / `SPF_FOREIGN_` / `SPF_RC_` / `SPF_BIZTAX` / `EJUSTICE_` / `MYPENSION_`.
- Profil incomplet → `MISSING` ; convention / cas pays non mappé → `ACCOUNTANT_REQUIRED` ; simulation partielle → `ESTIMATE`.
- **Biztax** = chemin dépôt officiel → `BLOCKED` / `ACCOUNTANT_REQUIRED` jusqu’à intégration réelle (pas de faux dépôt).
- **ejustice** = entrée recherche Moniteur / Justel / personnes morales → lookup only, **pas** filing.
- **RC** : jamais inventer un montant RC bien ; coef d’indexation uniquement s’il est publié SPF pour l’année ; RC absent → `MISSING`.
- **Airbnb** : réutiliser corpus tip existant ; gaps SPI / permis communal → `MISSING` / `ACCOUNTANT_REQUIRED` (inchangé).

## Tip wiring

**Appliqué** sur tip récupéré `jovatax-beta-test-source.zip` (Airbnb SPF + IPP/ISOC) → branche `cursor/jovatax-official-corpus-wire-9e17`.

| Zone tip | Statut |
|----------|--------|
| `sources.js` ids SPF/MYPENSION/EJUSTICE/Biztax/RC | OK |
| `pensionGuidance.js` / `foreignIncomeGuidance.js` / `cadastralIncome.js` | OK (guidance + honesty ; **pas** formules IPP inventées) |
| `situations.js` `retraite` + `revenus_etrangers` → `PARTIAL` | OK + gaps documentés |
| Sanitizer paths + ids | OK |
| Biztax filing | `BLOCKED` |
| ITAA chart migration | **non** (hors scope) |
| Push tip remote / publish / main | voir bilan |
