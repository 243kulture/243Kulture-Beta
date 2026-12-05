# Notes d’extraction — pensions (SPF + Cadre V EI 2026)

**Exposition :** `engine_only` · `clientFacing = false`  
**Fetched :** 2026-11-24  
**Sources :** `SPF_PENSION_DECLARATION` · `SPF_PENSION_IMPOTS` · `SPF_DECL_PART1_BXL_2026` (Cadre V)

---

## 1. Ma pension et ma déclaration (SPF)

URL : https://fin.belgium.be/fr/particuliers/declaration-impot/situation-personnelle/pensionnes/declaration

### Pension belge

- Pré-remplie dans proposition de déclaration simplifiée **ou** déclaration en ligne.
- Fiche papier **non requise** ; fiche consultable en ligne.
- Ne pas contacter le SPF Finances pour obtenir la fiche de pension.

### Pension étrangère

- SPF **n’a pas** les montants au moment de l’envoi → **pas** de pré-remplissage.
- Le contribuable complète lui-même ; garder pièces justificatives.
- Proposition simplifiée reçue → **corriger** en ajoutant ces revenus.
- Toujours reprendre **tous** les montants perçus dans la déclaration belge.
- Convention fiscale pays d’origine → détermine où la pension est imposée (BE vs pays source).
- **Cadre V** :
  - **Rubrique A** : montants de **toutes** les pensions (tous pays).
  - **Rubrique C** : **uniquement** chaque pension étrangère **exonérable** (réduction / 0 %).
- Application SPF pour pensions **DE / ES / FR / GR / IT / LU / NL** (comment mentionner + pays d’imposition) — moteur tip : pointer vers app SPF, **ne pas inventer** le mapping pays.

### Proposition simplifiée non systématique

Raisons fréquentes (liste SPF, non exhaustive) : pension étrangère ; certains revenus immobiliers ; indep / dirigeant ; revenus mobiliers ; activité complémentaire ; n° TVA actif ; **compte à l’étranger** ; …

### Qui contacter

| Sujet | Organisme |
|-------|-----------|
| Montant pension, fiches, changement situation familiale / revenus complémentaires, précompte sur pension, carrière | **Service fédéral des Pensions** |
| Déclaration / calcul d’impôt sur pension | **SPF Finances** |
| Impôt exact futur | **Impossible** (indexation + évolution règles) — honesty `ESTIMATE` / `ACCOUNTANT_REQUIRED` |

> INR (non-résidents) : page SPF précise que ces infos concernent **uniquement** l’IPP résident ; path INR → source séparée / `ACCOUNTANT_REQUIRED` si hors corpus.

---

## 2. Ma pension et mes impôts (SPF)

URL : https://fin.belgium.be/fr/particuliers/declaration-impot/situation-personnelle/pensionnes/impots

- Réduction d’impôt pour pension : **calculée automatiquement** selon situation personnelle + revenus imposables.
- Facteurs : précompte retenu, montant pension, réductions pension, autres revenus (ex. pensions alimentaires), autres réductions.
- Impôt plus élevé année N : souvent baisse du précompte mensuel ; comparer 2 années ; demander retenue supplémentaire au Service fédéral des Pensions **ou** versements anticipés SPF Finances.
- Hausse pension / activité complémentaire → peut impacter les réductions pour pension.
- Simulation : proposition simplifiée ; MyMinfin déclaration ; app **Tax-Calc** (estimation anonyme).
- **Pas** de montant exact futur → ne jamais inventer un « impôt dû » définitif.

**Non publié sur ces pages SPF (donc hors invent moteur) :** barème chiffré de la réduction pour pension / seuils de disparition. → Si demandé sans autre source officielle tip → `ACCOUNTANT_REQUIRED` / `MISSING`.

---

## 3. Cadre V — Explications partie 1 EI 2026 (revenus 2025) — extrait codes

Source PDF SPF : `explications-partie-1-bxl-2026.pdf` (structure Cadre V commune aux régions pour les codes fiche).

### Structure

| Rubrique | Contenu |
|----------|---------|
| **A** | Toutes pensions / rentes / capitaux imposables IPP (salariés, dirigeants, indep, régime légal) + pensions étrangères + pensions Parlement européen (Communautés) |
| **B** | Précompte professionnel retenu sur pensions A (fiche code **225**) — **jamais** d’impôt étranger en B |
| **C** | Uniquement pensions étrangères (et frais) ouvrant droit à réduction revenus étrangers **ou** imposition distincte **0 %** |

### Codes fiche 281.xx cités (revenus 2025) — transcription moteur, pas calcul inventé

| Code | Usage (synthèse SPF) |
|------|----------------------|
| 228 | Pensions légales ordinaires dès âge légal (hors survie) |
| 314 | Pensions déc. 2025 autorité publique (légales âge) |
| 230 | Arriérés pensions légales (âge) |
| 229 | Pensions de survie / allocations de transition ordinaires |
| 315 | Survie déc. 2025 autorité publique |
| 231 | Arriérés survie / transition |
| 211 | Autres pensions/rentes/capitaux imposables globalement (281.11 / 281.14) |
| 316 | Autres pensions déc. 2025 autorité publique |
| 212 | Arriérés autres pensions |
| 213 | Capitaux / valeurs de rachat imposables distinctement **33 %** |
| 245 | Idem **20 %** |
| 253 | Idem **18 %** |
| 232 | Valeur capitalisée pension légale âge (**16,5 %**) |
| 237 | Valeur capitalisée survie (**16,5 %**) |
| 214 | Autres capitaux **16,5 %** |
| 215 | Capitaux **10 %** |
| 216 | Rente de conversion |
| 217 / 224 / 226 | Accidents travail / maladies pro (281.16) — règles d’exclusion si pension toute/partie année |
| 219–222 | Épargne-pension (281.15) global / 33 % / 16,5 % / 8 % |
| 225 | Précompte professionnel |

### Rubrique C — quelles pensions étrangères seulement

- Exonérées **avec réserve de progressivité** (conventions ; pensions PE → pays « Union européenne »).
- Impôt **réduit de moitié** si perçues/imposées dans un pays **sans** convention BE.
- Imposables distinctement au taux **0 %** (exonérées par convention, etc.).
- Preuve conseillée en annexe ; déclaration papier → détails page 3.

### Honesty gates pension

| Situation | Statut |
|-----------|--------|
| Montants fiche BE absents | `MISSING` |
| Pension étrangère sans montant / sans pays | `MISSING` |
| Pays hors app SPF / convention non mappée tip | `ACCOUNTANT_REQUIRED` |
| Calcul réduction pension / impôt futur exact | `ESTIMATE` ou `ACCOUNTANT_REQUIRED` (pas de faux CONFIRMED) |
| INR pension | `ACCOUNTANT_REQUIRED` tant que hors corpus dédié |
| Cumul pension + pro / TVA / compte étranger | guidance déclaration complète → pas de faux « simplifiée OK » |
