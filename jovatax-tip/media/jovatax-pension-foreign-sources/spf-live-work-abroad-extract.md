# Notes d’extraction — habiter / travailler BE–étranger (SPF)

**Exposition :** `engine_only` · `clientFacing = false`  
**Fetched :** 2026-11-24

---

## Hub

URL : https://fin.belgium.be/fr/particuliers/international/habiter-travailler-belgique-etranger

Branches : États membres UE · chercheurs / impatriés · personnel organisation internationale.

---

## Différents États membres UE

URL : https://fin.belgium.be/fr/particuliers/international/habiter-travailler-belgique-etranger/differents-etats-membres-ue

### Principe

- Obligations souvent dans **deux** pays (résidence + activité) ; convention répartit le pouvoir d’imposition.
- BE a une convention **distincte** avec chaque État membre UE → **toujours** lire la convention + article du type de revenu.
- Résident BE : déclaration IPP **mondiale** ; si autre État a le droit d’imposer → demander **exonération** en BE.
- Méthode BE typique : **exonération avec réserve de progressivité** (pas d’impôt sur le revenu exonéré, mais pris en compte pour le taux des autres).
- Certaines conventions → taxe communale / agglomération sur le revenu exonéré.
- Activité **&lt; 183 jours** : exceptions possibles → BE peut taxer ; consulter convention.

### Travaille en BE, habite autre EM

- Si BE (État d’activité) a le droit d’imposer → déclaration **INR**.
- Calcul INR : impose revenus **source belge** ; déclarer aussi revenus mondiaux pour avantages.
- Quotité exonérée si revenus pro imposables en BE ≥ **75 %** du total pro :
  - **10.910 €** année revenus **2025** (EI **2026**)
  - **11.180 €** année revenus **2026** (EI **2027**)
  - peut augmenter selon situation personnelle (ex. enfants) — détails non exhaustifs ici → ne pas inventer majorations.
- Résidents **FR / NL / LU** sous 75 % : avantages personnels possibles mais **réduits** au prorata (règles distinctes FR vs NL/LU) → `ACCOUNTANT_REQUIRED` pour chiffrage.
- Si pays de résidence impose à bon droit revenus BE → exonération BE ; attestation de résidence fiscale ; cadre XIV pour revenus exonérés + étrangers si déclaration INR encore due.
- **Frontalier FR** : exception convention ; statut gelé au **31.12.2011** (plus de nouveaux) ; fin **2033** → path historique `ACCOUNTANT_REQUIRED`.

### Sportif / artiste étranger (synthèse SPF page)

- Souvent imposition BE sur prestations en BE.
- Sportif ≤ 30 j / 12 mois / débiteur → précompte **18 %** libératoire (sauf choix déclaration INR) ; &gt; 30 j → déclaration INR.
- Artiste spectacle → précompte **18 %** libératoire ; choix INR possible.
- Ces taux **18 %** sont sur la page SPF UE → utilisables comme paramètre tip **uniquement** pour ce path ; hors cas → ne pas généraliser.

---

## Chercheurs / contribuables impatriés

URL : https://fin.belgium.be/fr/particuliers/international/habiter-travailler-belgique-etranger/chercheurs-contribuables-impatries

- Régime favorable cadres / chercheurs impatriés **sous conditions**.
- Rémunérations BE à partir du **01.01.2022** : employeur peut prendre en charge certains frais comme remboursements de dépenses propres à l’employeur (limites légales).
- Attestation à signer → employeur annexe au formulaire de demande (contribuable vs chercheur).
- **Montants / plafonds non détaillés** sur la page fetchée → `ACCOUNTANT_REQUIRED` / `MISSING` pour calcul ; pas d’inventaire de taux.

---

## Personnel organisation internationale

Hub seulement (page enfant non fetchée en profondeur) → pointer hub SPF ; détail → `ACCOUNTANT_REQUIRED` jusqu’à extract dédié.

---

## Honesty

| Situation | Statut |
|-----------|--------|
| Convention pays non lue / non mappée | `ACCOUNTANT_REQUIRED` |
| Statut résident / non-résident ambigu | `MISSING` |
| Quotité INR 75 % sans totaux revenus | `MISSING` |
| Impatrié sans attestation / conditions | `MISSING` / `ACCOUNTANT_REQUIRED` |
| Filing Tax-on-web / INR depuis app | `BLOCKED` (pas d’intégration dépôt) |
