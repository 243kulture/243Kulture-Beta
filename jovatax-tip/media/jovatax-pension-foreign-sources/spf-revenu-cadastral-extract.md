# Notes d’extraction — revenu cadastral (SPF) · propriétaire / immobilier

**Exposition :** `engine_only` · `clientFacing = false`  
**Fetched :** 2026-11-24  
**Règle :** **jamais inventer un montant RC** d’un bien ; coef uniquement si publié SPF pour l’année

---

## Hub

URL : https://fin.belgium.be/fr/particuliers/habitation/revenu-cadastral  
Branches : définition/usage · déclaration · évaluation · notification · réclamation · visite 43T · **étranger**.

---

## Définition et usage

URL : https://fin.belgium.be/fr/particuliers/habitation/revenu-cadastral/definition-usage

- RC = valeur **fictive** (pas un vrai revenu) : revenu locatif annuel moyen **net** si location en **1975**.
- Fixé par SPF Finances ; déclarer : nouvelle construction / transformation / modification BE ; acquisition / vente / construction / transformation / modification **étranger**.
- Consultation RC **non indexé** : MyMinfin → Mon habitation → Consulter mes données immobilières.

### Coefficients d’indexation (SPF page définition)

| Année de revenus | Indice SPF |
|------------------|------------|
| 2024 | **2,1763** |
| 2025 | **2,2446** |
| 2026 | **2,3** (écrit « 2,3 » sur la page ; autres pages SPF location utilisent **2,3000**) |

Attention SPF : précompte immobilier → EI = année de revenus ; IPP → EI = année **suivante**.

### Usages

- BE : base du **précompte immobilier** (impôt **régional** — questions → région : SPW / Bruxelles Fiscalité / Vlabel).
- BE + étranger : base des **revenus immobiliers** dans la déclaration fiscale.

**Ne pas** inventer le précompte régional (taux régionaux hors cette page).

---

## Formule IPP courante (align corpus Airbnb / location particulier SPF)

Déjà dans [`../jovatax-airbnb-spf-sources/spf-extract-notes.md`](../jovatax-airbnb-spf-sources/spf-extract-notes.md) — confirmé pages location SPF :

- Déclarer RC **non indexé** code **1106/2106** (cadre III) quand applicable.
- Imposable typique bâti non loué / loué PP non-pro : **RC indexé × 1,4**  
  avec RC indexé = RC non indexé × coef (arrondi €).
- Coefs location SPF : **2,2446** (rev. 2025 / EI 2026) ; **2,3000** (rev. 2026 / EI 2027).

Si RC utilisateur **absent** → `MISSING` (pas de faux 0 ni RC inventé).  
Si année hors table coef tip → `ACCOUNTANT_REQUIRED`.

---

## RC biens à l’étranger

URL : https://fin.belgium.be/fr/particuliers/habitation/revenu-cadastral/etranger

### Obligation

- Déclarer acquisition, vente, modification notable de biens immo à l’étranger → SPF attribue un RC → à mentionner dans la déclaration.
- MyMinfin : « Déclarer un bien à l’étranger » (5 étapes) ; RC visible sous « Mes biens immobiliers à l’étranger ».
- Sans MyMinfin : formulaire PDF → SPF Finances AGDP Service RC étranger, Av. Prince de Liège 133 bte 459, 5100 Namur.
- Une déclaration par bien / unité d’habitation ou d’exploitation.
- Copropriétaires contribuables BE : **chacun** une déclaration (parts 1/2, 1/3, …).
- Terrain puis construction : d’abord RC non bâti ; après achèvement → déclaration modification pour bâti.
- Droits : pleine propriété, usufruit, emphytéose, superficie, droits étrangers assimilés (+ nue-propriété optionnelle).

### Calcul (SPF — paramètres publiés)

- RC ≈ revenu locatif annuel net **1975**.
- Bâti sans info 1975 : `(valeur vénale actuelle / facteur de correction) × 5,3 %` — facteurs dans circulaire SPF (**ne pas inventer** les facteurs ici).
- Terrain non bâti étranger : échelle **2 € / hectare**.
- Matériel & outillage : **5,3 %** de la valeur d’usage ; valeur d’usage présumée = **30 %** de la valeur d’investissement / revient à neuf (+ transformations).

### Réclamation

- Délai **2 mois** après notification ; contre-proposition obligatoire ; recommandé ; adresse Service RC étranger.
- Frais d’arbitrage (si arbitres) : barème % du RC notifié (7,5 % / 1 % / 0,75 %, min 75 €, max 1 000 €, etc.) — path rare → `ACCOUNTANT_REQUIRED`.
- Réévaluation hors délai : erreur matérielle ou baisse valeur ≥ **15 %** vs 1975 (force majeure / travaux autorité / tiers).

### Honesty RC

| Situation | Statut |
|-----------|--------|
| RC non indexé inconnu | `MISSING` |
| Coef année non publié dans corpus tip | `ACCOUNTANT_REQUIRED` |
| Facteur de correction 1975 (circulaire) non ingéré | `ACCOUNTANT_REQUIRED` pour recalcul RC étranger |
| Précompte immobilier régional chiffré | `ACCOUNTANT_REQUIRED` / hors moteur fédéral |
| Inventer RC « typique » commune / m² | **interdit** |
