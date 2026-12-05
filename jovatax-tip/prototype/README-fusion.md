# Archive Netto — prototype fusionné

> **Produit actuel : Jovatax** (`../src/jovatax-app.jsx`). Ce dossier conserve les livrables Netto d'origine ; les noms de fichiers ci-dessous ne sont pas renommés (traçabilité).

Ce dossier fusionne les deux prototypes précédents en un seul :

- **netto-prototype.zip** (parcours complet : connexion, choix de profil,
  logement, comptable, biens, facturation Peppol, messagerie comptable)
- **netto_v4_3_offres_prototype.zip** (système à 3 offres cliquables
  Essentiel / Pro / Full, avec verrouillage de fonctionnalités)

## Fichiers

- **netto.html** — version autonome, à ouvrir directement dans un navigateur
  (double-clic) ou à héberger telle quelle (Netlify, GitHub Pages, etc.).
  Aucune installation nécessaire : React, Tailwind et les icônes (SVG maison)
  sont chargés depuis des CDN publics ou inclus directement dans le fichier.

- **netto-app.jsx** — le composant React source, à réutiliser dans un vrai
  projet (Next.js, Vite, Create React App...). Dépendances : `react`,
  `lucide-react` (icônes).

## Ce que couvre le prototype fusionné

Repris de **netto-prototype** :
- Connexion / inscription (email ou Google/Apple, simulé)
- Choix de profil : indépendant, ou salarié/chômeur/ASBL
- Question propriétaire/locataire, avec suivi des biens en location
- Choix du comptable (géré dans l'app, ou comptable externe)
- Facturation avec taux de TVA belges réels (6/12/21 %) et envoi via Peppol
- Suivi dépenses (scan de ticket simulé)
- Onglet Impôts : échéances, documents, prise de rendez-vous
- Messagerie / conseils / résumés avec le comptable (offre Premium dédiée,
  19 €/49 € selon connexion au logiciel comptable)
- Checklist de documents adaptée aux profils simplifiés
- Résumé "argent qui arrive cette semaine" en accueil

Ajouté depuis **v4.3 — 3 offres**, puis simplifié à la demande :
- Un seul système d'abonnement pour toute l'app, à **2 niveaux** :
  **Essentiel** (gratuit — pensé pour une compta simple, notamment le
  profil salarié) et **Premium** (29 €/mois — banque, Peppol, rappels de
  loyer, messagerie, conseils, résumés et espace comptable complet)
- Badge d'abonnement cliquable dans la sidebar desktop et l'en-tête mobile,
  pour les profils Indépendant et Simplifié
- Nouvel onglet **Banque** (Indépendant, verrouillé en Essentiel) : compte
  pro synchronisé, transactions rapprochées
- Nouvel onglet **Comptable** — espace complet (Indépendant, verrouillé en
  Essentiel) : documents à valider, pièces manquantes, messages
- Composant `LockedFeature` générique pour tout écran verrouillé, avec
  bouton "Passer à Premium" ouvrant la sélection d'abonnement
- La messagerie/conseils/résumés avec le comptable (déjà présente dans
  Impôts) utilise désormais ce même abonnement global — plus de doublon
- **Facturation Peppol réservée au Premium** : sur l'offre Essentiel, le
  choix "Professionnel (TVA)" affiche un écran verrouillé — la connexion au
  réseau Peppol nécessite Premium. La facturation "Particulier" reste
  disponible sur les deux offres.
- **Plafond de 10 factures par semaine sur l'offre Essentiel** (glissant sur
  7 jours), avec compteur visible et écran verrouillé une fois la limite
  atteinte. Illimité en Premium.
- **Rappel de loyer en cas de retard** (section Biens, profils propriétaires) :
  bouton d'envoi de rappel automatique au locataire, réservé au Premium ;
  verrouillé sur Essentiel.

## Correctifs apportés

- **Création de compte impossible** : l'écran d'inscription référençait des
  champs (nombre de biens en location) jamais définis dans le composant,
  ce qui faisait planter l'app dès le clic sur "Créer un compte". Le bloc
  a été retiré — cette information est de toute façon redemandée juste
  après, à l'étape "propriétaire ou locataire".
- **Doublon d'offres d'abonnement** : il y avait deux systèmes de plans
  différents (un à 3 niveaux pour Banque/Comptable, un à 2 niveaux à prix
  différents pour la messagerie), affichés sur des écrans distincts. Tout
  a été fusionné en un seul système à 2 offres, cohérent partout dans
  l'app.

## Important

C'est un prototype de démonstration : les données ne sont pas persistées
(tout se réinitialise au rechargement), et aucune intégration réelle
n'existe derrière l'authentification, Peppol, la banque, les paiements ou
la messagerie — tout est simulé pour montrer l'expérience utilisateur.
