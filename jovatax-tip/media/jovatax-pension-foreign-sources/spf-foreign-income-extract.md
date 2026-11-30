# Notes d’extraction — revenus & comptes à l’étranger (SPF)

**Exposition :** `engine_only` · `clientFacing = false`  
**Fetched :** 2026-11-24  
**Sources :** hub + `/revenus` + `/comptes` + `/taxe-operations-bourse`

---

## Hub

URL : https://fin.belgium.be/fr/particuliers/international/revenus-comptes-etrangers

Résident belge → déclarer en Belgique : **revenus mondiaux**, comptes bancaires, biens immobiliers à l’étranger.  
Branches : revenus · comptes (PCC BNB + déclaration) · taxe opérations de bourse (intermédiaire étranger).

---

## Revenus à l’étranger

URL : https://fin.belgium.be/fr/particuliers/international/revenus-comptes-etrangers/revenus

### Obligation

- Résident belge : **tous** revenus mondiaux + immo étranger, quel que soit le pays (expatrié, frontalier, placement, immo seul).
- Types cités : salaires étrangers ; **pensions** étrangères ; revenus immo étrangers ; dividendes / intérêts placements étrangers ; assurances-vie étrangères.
- Toujours rentrer une déclaration mentionnant belges **et** étrangers.
- Proposition simplifiée si revenus étrangers non pré-remplis → **ne pas** s’y fier ; rentrer une déclaration.
- Non-déclaration → amendes / accroissements ; échanges automatiques d’informations.

### Imposition

- Impôt en BE **ou** pays source selon **conventions** préventives de double imposition.
- Même si **exonérés** en BE par convention → **déclarer** (réserve de progressivité ; parfois taxe communale / agglomération).
- App SPF pays courants : **DE, ES, FR, GR, IT, LU, NL, UK** — comment mentionner, pays d’imposition, taxe communale/agglo.
- Autres pays → consulter la convention ; **ne pas inventer** le traitement tip.

### Spécificité NL (résident BE, travail NL)

- « Non-résident éligible » NL si ≥ **90 %** revenus imposés aux NL (revenus mondiaux ; couple = cumuls).
- Attestation revenus validée par SPF Finances → admin NL ; envoi MyMinfin ou courrier Namur ; traitement après déclaration BE, envoi NL **fin décembre** de l’EI.
- Cadres formulaire 2–4 : ne laisser **aucune** rubrique vide (mettre `0`).

### Honesty revenus étrangers

| Situation | Statut |
|-----------|--------|
| Montants / type / pays absents | `MISSING` |
| Pays hors app SPF / convention non mappée | `ACCOUNTANT_REQUIRED` |
| Crédit d’impôt / formules 276… non dans corpus | `ACCOUNTANT_REQUIRED` |
| Helper tip `foreignDividendPressure` seul | alerte ≠ régime complet |

---

## Comptes à l’étranger

URL : https://fin.belgium.be/fr/particuliers/international/revenus-comptes-etrangers/comptes

### Quoi déclarer

- Comptes auprès établissement banque / change / crédit / épargne **à l’étranger** : bancaires, titres, crypto (conseil SPF même si obligations crypto peuvent évoluer).
- Paypal / Google etc. : en principe **non**, sauf activité pro **ou** solde au-delà du délai technique ; n° compte PCC = e-mail du service.
- Assurance-vie individuelle étrangère : **cadre XIII rubrique B** déclaration **seulement** — **pas** PCC.
- Même courte durée dans l’année → déclarer.
- (Co)titulaire ou compte enfant → déclaration personnelle.

### Double obligation

1. **PCC** (BNB) — **une fois** (ouverture) au plus tard au dépôt déclaration année suivante ; aussi clôture / correction.
2. **Déclaration IPP** chaque année — **cadre XIII rubrique A**.

Proposition simplifiée + compte étranger → **ne pas** s’y fier ; déclaration complète.

### PCC pratique (SPF)

- En ligne BNB (eID / itsme) ou formulaire papier → BNB PCC, Bd Berlaimont 14, 1000 Bruxelles ; **pas** d’e-mail.
- Sanctions / CRS / FATCA : échanges automatiques (identité, NIF, solde, etc.).

### Honesty comptes

| Situation | Statut |
|-----------|--------|
| Compte étranger signalé sans détail | `MISSING` (pays / existence) |
| Dépôt PCC / DivTax depuis Jovatax | `BLOCKED` / `ACCOUNTANT_REQUIRED` (pas d’intégration) |
| Crypto règles exactes | `ACCOUNTANT_REQUIRED` si doute (SPF : « peuvent évoluer ») |

---

## Taxe sur les opérations de bourse (intermédiaire étranger)

URL : https://fin.belgium.be/fr/particuliers/international/revenus-comptes-etrangers/taxe-operations-bourse

- PP résidence habituelle BE (et PM siège BE) : TOB due si opérations via intermédiaire **étranger**, sauf preuve déjà acquittée.
- Opérations : cessions/acquisitions titres BE/étrangers ; rachats actions capitalisation SICAV (quand conclues/exécutées en BE).
- Paiement compte SPF `BE39 6792 0022 9319` (BIC GEBABEBB) ; délais donneur d’ordre vs intermédiaire (derniers jours ouvrables mois+1 / mois+2).
- Depuis **14.07.2025** : plus de déclaration TOB par e-mail → MyMinfin « Taxes diverses » / DivTax ou papier Namur.
- **Pas** de taux TOB chiffrés sur cette page → ne pas inventer ; `ACCOUNTANT_REQUIRED` / `MISSING` pour calcul TOB.
