# Notes d’extraction — mypension.be

**Exposition :** `engine_only` · `clientFacing = false`  
**Fetched :** 2026-11-24  
**URL :** https://www.mypension.be/fr  
**Id corpus :** `MYPENSION_BE`

## Résultat fetch

La page publique a répondu un **shell de chargement** + message « navigateur non compatible » (FR/NL/DE/EN). **Aucun** contenu métier pension (montants, droits, simulateur) n’a pu être extrait dans cet environnement.

## Rôle produit (sans inventer)

- Portail officiel **Service fédéral des Pensions** / carrière & droits pension (identité citoyenne).
- SPF Finances (pages pension déclaration) oriente vers le Service fédéral des Pensions pour : fiches, montant pension, changements situation, précompte sur pension, carrière.
- Jovatax tip : traiter `MYPENSION_BE` comme **pointeur documentaire** (où consulter carrière / fiche), **pas** comme source de barèmes fiscaux.

## Honesty

| Besoin | Statut |
|--------|--------|
| Données carrière / montant pension live | `MISSING` (pas d’API ; pas de scrape inventé) |
| Lien « consultez mypension » dans guidance | OK engine-only |
| Calcul fiscal à partir de mypension | `ACCOUNTANT_REQUIRED` / `MISSING` jusqu’à saisie utilisateur + corpus SPF |

## Suivi

Relancer fetch (navigateur moderne / session) lors du tip wiring si un snapshot HTML authentifié n’est pas requis ; **ne jamais** stocker de données personnelles utilisateur.
