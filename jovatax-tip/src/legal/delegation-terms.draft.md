# Brouillon — Conditions de délégation autonome Pro+ (JOVATAX)

**Statut :** BROUILLON POUR REVUE AVOCAT — **non validé juridiquement**.  
Ne pas présenter comme texte légalement approuvé. Ne pas affirmer que des clauses de responsabilité utilisateur exonèrent Jovatax de ses obligations légales.

## 1. Objet

La délégation Pro+ autorise temporairement l’assistant Jovatax à exécuter certaines tâches **réversibles** sur les données que l’utilisateur a explicitement autorisées, pendant une durée limitée (ex. 1 heure).

## 2. Consentement préalable obligatoire

Avant activation, l’utilisateur doit confirmer explicitement :

1. **Durée** de la délégation  
2. **Catégories de tâches** autorisées  
3. **Périmètre d’accès aux données**  
4. **Actions automatiques** autorisées  
5. **Actions restant soumises à confirmation**  
6. **Limites financières** (le cas échéant)  
7. **Conditions de révocation**  
8. **Acceptation des présentes limites**

Preuve de consentement : horodatage + contenu du consentement stockés côté serveur (`jovatax_delegation_grants.consent`).

## 3. Expiration et non-renouvellement

- La délégation **expire automatiquement** à la fin de la durée.  
- L’IA **ne peut pas renouveler silencieusement** la délégation.  
- Un nouveau cycle exige un nouveau consentement explicite.

## 4. Révocation

L’utilisateur peut révoquer immédiatement. Dès révocation : arrêt des nouvelles actions ; journal conservé ; notification « terminé / intervention requise » selon l’état.

## 5. Actions toujours soumises à confirmation

Même avec délégation active : paiements, coordonnées bancaires, dépôts fiscaux, émission/annulation de facture à impact majeur, modification de données fiscales, contrats, communications exceptionnelles, actes irréversibles ou à risque financier.

La délégation **ne contourne jamais** les permissions serveur (plan, RLS, quotas).

## 6. Journal

Chaque action significative est journalisée (avant / après, statut). L’utilisateur peut consulter, signaler une erreur, et demander correction dans les limites techniques.

## 7. Limites de responsabilité (brouillon — revue HUMAN)

- Les sorties de l’assistant sont des **aides** ; les déclarations fiscales officielles restent de la responsabilité de l’utilisateur / de son conseil.  
- **Aucune clause** de ce brouillon ne doit être interprétée comme une renonciation aux obligations légales de Jovatax (RGPD, pratiques commerciales, responsabilité produit numérique, etc.).  
- Mémoire conversationnelle ≠ ledger comptable officiel.

## 8. HUMAN — validation requise

- [ ] Revue avocat (BE) des CGU § plans / délégation  
- [ ] Alignement Privacy / registre traitements  
- [ ] Textes d’affichage précontractuel avant checkout Mollie (8,99 / 29 / 119 €)  
- [ ] Clauses fair use Pro+ / anti-abus  
