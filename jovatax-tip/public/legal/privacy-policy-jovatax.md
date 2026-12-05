# Politique de confidentialité — Jovatax

**Version document :** `stub-0.1` (technique, non définitive)  
**Dernière mise à jour :** 1er octobre 2026  

> **Avertissement :** ce texte est un socle opérationnel pour la bêta privée. Tout élément non confirmé par un conseil juridique qualifié en Belgique est marqué **À VALIDER JURIDIQUEMENT**. Il ne constitue pas un avis juridique.

---

## 1. Responsable du traitement

**À VALIDER JURIDIQUEMENT** — Identité légale du responsable du traitement (personne physique ou morale belge), forme juridique, numéro d’entreprise (BCE), siège social et coordonnées de contact officielles.

## 2. Contact vie privée

Pour toute question relative à vos données personnelles ou pour exercer vos droits :

- **Contact vie privée :** **À VALIDER JURIDIQUEMENT** (adresse e-mail et/ou formulaire dédié à publier).
- **Délégué à la protection des données (DPO) :** **À VALIDER JURIDIQUEMENT** — indiquer si un DPO est désigné (obligatoire ou non selon l’analyse juridique) et ses coordonnées le cas échéant.

## 3. Portée

Cette politique décrit le traitement des données personnelles dans l’application **Jovatax** (gestion simplifiée de factures, dépenses, documents et estimations fiscales pour des utilisateurs en Belgique), y compris pendant la **bêta privée** sur invitation.

## 4. Catégories de données traitées

Selon votre utilisation, nous pouvons traiter :

| Catégorie | Exemples |
|-----------|----------|
| Données de compte | Adresse e-mail, identifiant utilisateur, nom affiché |
| Données d’onboarding | Type de profil (indépendant, simplifié), choix comptable |
| Données fiscales et comptables saisies | Profil fiscal, factures, dépenses, documents, montants, TVA |
| Fichiers | Justificatifs uploadés (photos, PDF) dans l’espace de stockage privé |
| Abonnement | Statut Premium, identifiants de paiement chez le prestataire (si activé) |
| Consentements | Versions acceptées des CGU, politique de confidentialité, NDA bêta privée |
| Données techniques | Journaux d’authentification et d’infrastructure (via hébergeur) |

Nous ne vous demandons pas de numéro national (NISS) dans l’application actuelle, sauf si vous le saisissez volontairement dans un champ libre — **À VALIDER JURIDIQUEMENT** quant aux champs autorisés en production.

## 5. Finalités et bases juridiques

Pour chaque finalité, la base juridique applicable doit être confirmée par un juriste (**À VALIDER JURIDIQUEMENT**).

| Finalité | Description | Base juridique (indicative) |
|----------|-------------|-----------------------------|
| Création et gestion du compte | Inscription, connexion, sécurité | **À VALIDER** — ex. exécution du contrat / intérêt légitime |
| Fourniture du service | Sauvegarde factures, dépenses, documents, calculs | **À VALIDER** — ex. exécution du contrat |
| Assistant intégré | Réponses basées sur moteurs locaux (sans LLM externe) | **À VALIDER** — ex. exécution du contrat |
| Abonnement Premium | Paiement et gestion d’abonnement via Mollie (si activé) | **À VALIDER** — ex. exécution du contrat / obligation légale comptable |
| Portail comptable | Partage lecture avec un comptable autorisé par vous | **À VALIDER** — ex. exécution du contrat / consentement |
| Bêta privée | Invitation, NDA, traçabilité des acceptations | **À VALIDER** — ex. consentement / exécution contrat bêta |
| Support et demandes RGPD | Export, suppression, exercice des droits | **À VALIDER** — ex. obligation légale / intérêt légitime |
| Sécurité | Prévention des abus, journaux techniques | **À VALIDER** — ex. intérêt légitime |

## 6. Destinataires

- Personnel habilité du responsable du traitement (**À VALIDER JURIDIQUEMENT** — périmètre et accès).
- **Sous-traitants** listés en section 7 (accès strictement nécessaire).
- Comptable que **vous** désignez, dans le cadre d’un grant actif que vous contrôlez.
- Autorités compétentes si la loi l’exige (**À VALIDER JURIDIQUEMENT**).

Nous ne vendons pas vos données personnelles.

## 7. Sous-traitants et hébergement

Traitements confiés à des prestataires (inventaire technique — statut contractuel **À VALIDER JURIDIQUEMENT**) :

| Prestataire | Rôle | Localisation indicative | DPA |
|-------------|------|-------------------------|-----|
| Supabase Inc. | Auth, base de données PostgreSQL, stockage fichiers, Edge Functions | Région projet : **UE** (à confirmer sur le projet actif) | **À VALIDER JURIDIQUEMENT** — DPA non attesté ici |
| Mollie B.V. | Paiements Premium (si activé) | **À VALIDER JURIDIQUEMENT** | **À VALIDER JURIDIQUEMENT** |
| Fournisseur e-mail Auth (Supabase) | E-mails de confirmation | **À VALIDER JURIDIQUEMENT** | **À VALIDER JURIDIQUEMENT** |

Voir le document interne `sous-traitants-jovatax.md` pour le détail opérationnel.

## 8. Transferts hors EEE

**À VALIDER JURIDIQUEMENT** — Vérifier pour chaque sous-traitant s’il existe un transfert hors Union européenne et, le cas échéant, les garanties (clauses types, décision d’adéquation, etc.).

## 9. Durées de conservation

Les durées ci-dessous sont **indicatives** et doivent être validées par un juriste compte tenu des obligations fiscales et comptables belges (**À VALIDER JURIDIQUEMENT**).

- **Données de compte et dossier :** tant que le compte est actif ; suppression ou anonymisation après demande de suppression, sous réserve des exceptions légales.
- **Factures, dépenses, documents :** **À VALIDER JURIDIQUEMENT** (durées légales de conservation comptable/fiscale pouvant s’appliquer au responsable du traitement ou à l’utilisateur en tant qu’assujetti).
- **Consentements et preuves bêta :** **À VALIDER JURIDIQUEMENT** (durée de preuve après fin de relation).
- **Journaux techniques :** **À VALIDER JURIDIQUEMENT** (durée limitée au nécessaire sécurité).

La suppression de compte dans l’application vise à effacer les données accessibles via Jovatax ; elle **ne garantit pas** l’effacement immédiat de toutes les copies (sauvegardes, obligations légales) — voir politique de conservation interne.

## 10. Sécurité

Mesures techniques et organisationnelles proportionnées : chiffrement en transit (HTTPS), authentification, **Row Level Security** sur les tables métier, bucket de fichiers privé par utilisateur, secrets serveur non exposés au client, Edge Functions pour opérations sensibles (ex. suppression de compte).

**À VALIDER JURIDIQUEMENT** — formalisation du programme de sécurité et des audits.

## 11. Vos droits (RGPD)

Vous disposez, dans les conditions du RGPD et de la loi belge, des droits d’**accès**, de **rectification**, d’**effacement**, de **limitation**, d’**opposition**, de **portabilité**, et de **retrait du consentement** lorsque le traitement est fondé sur le consentement.

**Dans l’application (Paramètres → Confidentialité), lorsque la persistance est activée :**

- Consulter cette politique et les versions de consentement enregistrées ;
- Télécharger une copie de vos données (export JSON) ;
- Demander la suppression de votre compte et des données associées ;
- Contacter le responsable via le canal publié (**À VALIDER JURIDIQUEMENT**).

Délai de réponse : **À VALIDER JURIDIQUEMENT** (un mois en principe, prolongation possible).

Réclamation auprès de l’**Autorité de protection des données (APD)** : [https://www.autoriteprotectiondonnees.be](https://www.autoriteprotectiondonnees.be).

## 12. Cookies et traceurs

L’application web actuelle s’appuie principalement sur le **stockage de session d’authentification** (Supabase) et le stockage local technique du navigateur pour le fonctionnement. **À VALIDER JURIDIQUEMENT** — politique cookies distincte si des traceurs non essentiels (analytics, marketing) sont ajoutés.

## 13. Intelligence artificielle et assistant

L’**assistant Jovatax** utilise des **moteurs fiscaux et comptables déterministes exécutés dans votre navigateur** (intentions, calculs, conseils). **Aucun modèle de langage externe (LLM) n’est appelé** pour traiter vos messages dans la version actuelle du code.

Si un service d’IA externe était ajouté ultérieurement, cette politique serait mise à jour **avant** activation, avec information sur les données envoyées, le fournisseur et vos choix.

## 14. Mineurs

Le service s’adresse aux personnes capables de contracter en Belgique. **À VALIDER JURIDIQUEMENT** — politique d’âge minimum.

## 15. Modifications

Nous pouvons mettre à jour cette politique. En cas de changement substantiel, nous vous informerons par un moyen approprié (**À VALIDER JURIDIQUEMENT**) et pourrons solliciter un nouveau consentement si nécessaire.

---

*Document de travail Jovatax — ne pas publier comme version finale sans relecture juridique.*
