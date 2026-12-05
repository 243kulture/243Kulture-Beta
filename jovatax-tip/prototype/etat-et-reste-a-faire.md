# Archive Netto — où on en était et ce qu'il restait à faire

> Document historique (avant le renommage **Jovatax**). Ne décrit pas l'état du dépôt actuel.

*« ta compta, sans compta »* — appli comptable belge pour indépendants, déclarants simplifiés et propriétaires.

Dernier livrable : `netto-web.zip` (Next.js + Supabase + Mollie).

---

## 1. Ce qui est fait (réel)

- **Inscription / connexion** réelles, profil sauvegardé en base (Supabase).
- **Paiement et abonnement Premium** réels via Mollie (29 €/mois), annulation réelle.
- **Espace comptable `/pro`** :
  - liste des clients avec leur situation
  - consultation des vrais documents envoyés (photo/PDF via Supabase Storage)
  - gestion réelle des demandes de rendez-vous (confirmer / refuser)
- **Envoi réel de documents** pour les profils Indépendant et Simplifié.
- **Facturation Peppol réelle** (profil Indépendant, offre Premium) via e-invoice.be, résultat (succès/échec) enregistré en base.

## 2. Encore en démo

- Factures et dépenses (hors Peppol)
- Banque (aucune connexion réelle)

---

## 3. Reste à faire

### Priorité haute (pour ouvrir à de vrais testeurs)

1. **Peppol — passer en réel**
   - [ ] Activer le mode réel (clé live)
   - [ ] Vérifier les champs de l'API avant le premier envoi en production
2. **Aligner les offres**
   - [ ] Le prototype fusionné prévoyait Essentiel (~19 €) / Pro (~49 €) / Full
   - [ ] Le socle réel n'a qu'un Premium à 29 €
   - [ ] Trancher la grille finale et l'implémenter dans Mollie
3. **Mise en ligne**
   - [ ] Choisir le nom de domaine
   - [ ] Choisir l'hébergeur
   - [ ] Variables d'environnement de production
   - [ ] Webhook Mollie en production

### Priorité moyenne

4. **Factures / dépenses réelles** (persistance en base, plus seulement la démo)
5. **Banque**
   - [ ] Vraie connexion bancaire (agrégateur PSD2)
   - [ ] Lien avec les paiements d'abonnement
6. **Messagerie comptable** : encore séparée de l'espace pro, à unifier

### Plus tard

7. **Apps natives** iOS / Android
8. **App pro** côté comptable, connectée à l'app client (réception des demandes de RDV)

### Confiance et finitions

9. Crédibilité et mentions légales, RGPD / politique de confidentialité, CGU
10. Polish UX — garder le parcours très simple pour des non-comptables

---

## 4. Ordre conseillé

**1 → 2 → 3**, puis 4 et 5, puis messagerie, puis apps natives.
