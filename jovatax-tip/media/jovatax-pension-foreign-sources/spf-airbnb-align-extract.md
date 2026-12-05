# Snapshot SPF — location plateforme + align corpus Airbnb tip (JV-59)

**Exposition :** `engine_only` · `clientFacing = false`  
**Fetched :** 2026-11-24  
**URL :** https://fin.belgium.be/fr/particuliers/declaration-impot/revenus/location-plateforme-ligne-airbnb-booking  
**Id :** `SPF_AIRBNB_PLATFORM` (déjà enregistré tip JV-59)

## Alignement

Corpus tip existant (ne pas dupliquer invent) :

- [`../jovatax-airbnb-spf-sources/README.md`](../jovatax-airbnb-spf-sources/README.md)
- [`../jovatax-airbnb-spf-sources/spf-extract-notes.md`](../jovatax-airbnb-spf-sources/spf-extract-notes.md)
- [`../jovatax-airbnb-spf-sources/regional-tourism-extract.md`](../jovatax-airbnb-spf-sources/regional-tourism-extract.md)
- Bilan : [`../../docs/jovatax-airbnb-spf-location-bilan.md`](../../docs/jovatax-airbnb-spf-location-bilan.md)

Ce fichier = **re-fetch 2026-11-24** pour confirmer cohérence ; montants / forfaits restent ceux du corpus tip (SPF location particulier + collab EI 2026), **pas** réinventés ici.

---

## Contenu page (confirmé)

- Particulier loue via plateforme → obligation de déclarer.
- Meublé hors activité pro, à PP qui n’utilise pas le bien professionnellement :
  - revenus immobiliers **cadre III**
  - location meubles = revenus mobiliers **cadre VII**
- Services payants (ménage, petit-déj., …) → bénéfices/profits fortuits/occasionnels → **cadre XV** (partie 2).
- Règles distinctes : plateforme **agréée économie collaborative** ; locations **professionnelles**.
- Fiche fiscale annuelle plateforme (aperçu bruts location + services).
- Arbre décisionnel : meublé ? → services oui/non → pro oui/non.

### TVA meublé (page)

- Location **&gt; 3 mois** : toujours exonérée TVA.
- **&lt; 3 mois** hôtels/motels : toujours TVA.
- Établissements fonction similaire, séjour habituel &lt; 3 mois : TVA si ≥ 1 parmi : réception physique ; linge ≥ 1×/semaine si séjour &gt; 1 semaine ; petit-déj. quotidien.
- Si TVA due : facturer, s’identifier, déclaration début activité, déclaration périodique, paiement, comptabilité (sauf régime collab éventuel).
- Renvoi doc « Fourniture des logements meublés – modification 01.07.2022 ».

---

## Gaps régionaux (inchangés — honesty)

| Gap | Statut moteur |
|-----|----------------|
| Extrait SPI / casier | `MISSING` si absent ; `ACCOUNTANT_REQUIRED` si doute / validité non vérifiée |
| Permis / attestation urbanisme **communaux** | Toujours `ACCOUNTANT_REQUIRED` tant que non vérifié commune |
| Taxe de séjour communale | Hors slice — ne pas inventer |

Réf. : `REGIONAL_TOURISM_GAPS` tip Airbnb.

## Action tip (quand tip dispo)

- Réutiliser `SPF_AIRBNB_PLATFORM` existant ; optionnel : timestamp `lastVerified` = 2026-11-24.
- Pas de nouveau barème ; pas de merge forcé avec pension/foreign sauf profil mixte honesty.
