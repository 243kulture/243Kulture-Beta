# Corpus moteur — hébergement touristique régional (WL / VL / BXL)

**Exposition :** `engine_only` · `clientFacing = false` · tip-only

## Sources

| Id | URL | Région |
|----|-----|--------|
| TW_HEBERGEMENTS | https://www.tourismewallonie.be/hebergements/ | WL |
| TV_HOME | https://toerismevlaanderen.be/nl | VL (portail) |
| TV_AANMELDING | https://toerismevlaanderen.be/nl/logies/aanmelding | VL (aanmelding) |
| NOTAIRE_AIRBNB | https://www.notaire.be/actualites/quelles-sont-les-regles-pour-louer-votre-maison-ou-votre-appartement-sur-airbnb | Cross-région (synthèse 09/03/2022) |
| BXL_CONTROLES | https://economie-emploi.brussels/hebergement-touristique-particulier-controles | BXL |
| BXL_DOSSIER | https://economie-emploi.brussels/hebergement-touristique-particulier-dossier | BXL |

## Wallonie (WL)

- Hébergement touristique = logement régulier ou occasionnel, ≥ 1 nuit, payant → Code wallon du tourisme.
- **Enregistrement obligatoire** avant mise en location (Commissariat / Tourisme Wallonie) → n° d’enregistrement.
- Fournir : infos identité/adresse/capacité ; **ASI ou ACS** (sauf exceptions camps/motorhome) ; **extrait de casier judiciaire** (< 6 mois).
- Pas de frais d’enregistrement.
- Certification facultative (dénominations protégées).
- Urbanisme : depuis 2023, certains hébergements → **permis d’urbanisme communal** (Code wallon aménagement du territoire) — **gap commune**.
- Notaire.be : déclaration d’exploitation ; ASI/ACS ; pas de condamnation pénale ; assurance RC ; séjour ≥ 1 nuit.

## Vlaanderen (VL)

- Tout logies payant pour touristes → **aanmelding verplicht** bij Toerisme Vlaanderen (Logiesdecreet), aussi occasionnel Airbnb/Booking.
- Portail uitbaters → **registratienummer** immédiat (online) ; sinon formulaire.
- Conditions de base (synthèse Logiesdecreet / portail) : aanmelding ; brandveiligheid ; confort/hygiène ; assurances ; pas de condamnations listées ; ≥ 1 nuit (pas à l’heure) ; titre de propriété ou bail permettant l’exploitation ; communication honnête ; **règles urbanistiques / permis** (commune).
- Portail d’accueil Toerisme Vlaanderen confirme l’obligation d’aanmelden.

## Bruxelles (BXL)

- Déclaration préalable → **numéro d’enregistrement** + logo avant exploitation (Bruxelles Économie et Emploi).
- Dossier : identité + casier (< 3 mois) ; assurance RC + preuve prime ; précompte immobilier (proprio) ou bail + accord propriétaire (locataire) ; accord AG copropriété si applicable ; ASI/ACS (ou preuve demande commune) ; **attestation urbanisme** (ou preuve demande commune) ; plan ; photos.
- Contrôles : inspecteurs BEE ; amendes administratives (montants publiés, décimes) ; suspension / retrait du n°.
- Ordonnance 01/02/2024 (+ arrêtés d’exécution) ; ancienne ordonnance 08/05/2014 encore citée.

## Gaps corpus (non inventés)

| Gap | Statut moteur |
|-----|----------------|
| **Extrait SPI / casier** (délivrance, validité exacte, modèle SPI) | `MISSING_INFORMATION` si absent ; `ACCOUNTANT_REQUIRED` si doute — pas de faux « OK » |
| **Permis / attestation urbanisme communaux** | Toujours **commune-specific** → `ACCOUNTANT_REQUIRED` tant que non fourni / non vérifié |
| Taxe de séjour communale | Hors slice — ne pas inventer |
| Normes incendie détaillées par type | Hors slice chiffré — gate documentaire seulement |
