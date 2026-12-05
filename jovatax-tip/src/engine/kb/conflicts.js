// @ts-check
import { src } from "./sources.js";

/**
 * @typedef {Object} RuleConflict
 * @property {string} id
 * @property {"RULE_CONFLICT"|"SOURCE_ANOMALY"} type
 * @property {string[]} ruleIds
 * @property {{ statement: string, source: ReturnType<typeof src> }} ruleA
 * @property {{ statement: string, source: ReturnType<typeof src>, corroboratedBy?: ReturnType<typeof src>[] }} ruleB
 * @property {string} period
 * @property {"A_VERIFIER"} status
 * @property {string} engineBehaviour   What the engines do while unresolved.
 */

/** @type {RuleConflict[]} */
export const CONFLICTS = [
  {
    id: "CONFLICT_EPARGNE_REGLEMENTEE_PLAFOND", type: "RULE_CONFLICT", ruleIds: ["IPP_EPARGNE_REGLEMENTEE"],
    ruleA: { statement: "Exonération des intérêts d'épargne réglementée : 980 € par personne", source: src("IPP_IV", "Système intérieur belge (p. 3)") },
    ruleB: { statement: "Exonération : 1.020 € par contribuable et par an", source: src("IPP_IV", "Dépôts d'épargne sans précompte (p. 5) ; exercice corrigé n° 4") },
    period: "Ex. imp. 2025", status: "A_VERIFIER",
    engineBehaviour: "Calcul avec 1.020 € (valeur utilisée dans l'exercice corrigé) et statut RULE_CONFLICT sur le résultat.",
  },
  {
    id: "CONFLICT_GARDE_ENFANTS_AGE", type: "RULE_CONFLICT", ruleIds: ["IPP_REDUCTION_GARDE_ENFANTS"],
    ruleA: { statement: "Frais de garde : enfants de moins de 12 ans (18 ans si handicap)", source: src("IPP_II", "Co-parenté — conséquences fiscales") },
    ruleB: { statement: "Frais de garde : enfants de moins de 14 ans (21 ans si handicap)", source: src("SOL_2204", "Tableau des réductions") },
    period: "Ex. imp. 2025", status: "A_VERIFIER",
    engineBehaviour: "Âge < 12 ans : calcul normal. Entre 12 et 14 ans : RULE_CONFLICT, montant présenté sous réserve.",
  },
  {
    id: "CONFLICT_LONGS_DEPLACEMENTS_DIRIGEANT", type: "RULE_CONFLICT", ruleIds: ["IPP_FORFAIT_LONGS_DEPLACEMENTS", "IPP_FORFAIT_DIRIGEANT"],
    ruleA: { statement: "Le forfait complémentaire pour longs déplacements est présenté dans le régime des salariés", source: src("IPP_I", "Salariés et titulaires de bénéfices") },
    ruleB: { statement: "Le forfait complémentaire de 75 € est ajouté aux frais forfaitaires d'un gérant", source: src("SOL_1102", "Ex. 2.2") },
    period: "Ex. imp. 2025", status: "A_VERIFIER",
    engineBehaviour: "Dirigeant ≥ 75 km : les deux variantes sont calculées, la variante sans supplément est retenue, statut RULE_CONFLICT.",
  },
  {
    id: "CONFLICT_PLUS_VALUE_TRAVAUX", type: "RULE_CONFLICT", ruleIds: ["IPP_PLUS_VALUE_IMMOBILIERE"],
    ruleA: { statement: "Frais d'acquisition réels ou 25 % ; puis 5 % par année ; puis ajout séparé des travaux facturés par des professionnels (hors travaux faits soi-même)", source: src("IPP_V", "Détermination de la base imposable") },
    ruleB: { statement: "Les travaux sont comparés au forfait de 25 % comme « frais réels » et l'indexation de 5 % s'applique aussi aux travaux", source: src("IPP_V", "Exemple bâtiment ; exercice corrigé B5") },
    period: "Toutes périodes", status: "A_VERIFIER",
    engineBehaviour: "Calcul selon les exemples chiffrés ; si des travaux sont saisis, statut RULE_CONFLICT et avertissement.",
  },
  {
    id: "CONFLICT_DROITS_AUTEUR_TAUX_TRANCHE", type: "RULE_CONFLICT", ruleIds: ["IPP_DROITS_AUTEUR"],
    ruleA: { statement: "Droits d'auteur jusqu'au plafond : précompte libératoire de 15 %", source: src("IPP_IV", "Tableau droits d'auteur, ligne 1 ; exercice corrigé n° 1") },
    ruleB: { statement: "Au-delà du plafond, la tranche de 73.070 € supporte un précompte libératoire de 30 %", source: src("IPP_IV", "Tableau droits d'auteur, ligne 2") },
    period: "Ex. imp. 2025", status: "A_VERIFIER",
    engineBehaviour: "≤ 73.070 € : 15 %. Au-delà : RULE_CONFLICT, estimation à 15 % sur la tranche et barème sur l'excédent.",
  },
  {
    id: "CONFLICT_NOTE_CREDIT_SENS", type: "RULE_CONFLICT", ruleIds: ["VAT_NOTES_CREDIT", "ACC_NOTES_CREDIT_DEBIT"],
    ruleA: { statement: "« Une note de crédit augmente une facture existante. Une note de débit diminue une facture existante. »", source: src("COMPTA", "Applications pratiques — Documents") },
    ruleB: { statement: "CA = ventes + notes de débit émises − notes de crédit émises", source: src("COMPTA", "Règle 9 ; Exercice 14"), corroboratedBy: [src("GRILLE_TVA", "Grilles 48, 49, 64, 84, 85, 63 : notes de crédit = corrections négatives"), src("F625", "Cadres II G et III B")] },
    period: "Toutes périodes", status: "A_VERIFIER",
    engineBehaviour: "Les moteurs suivent la règle 9 (appliquée dans les exercices chiffrés et confirmée par les grilles de la déclaration). La formulation contraire est gardée pour vérification.",
  },
  {
    id: "CONFLICT_CONSERVATION_DUREE", type: "RULE_CONFLICT", ruleIds: ["ACC_OBLIGATIONS", "VAT_CONSERVATION"],
    ruleA: { statement: "Garder tout 10 ans", source: src("COMPTA", "Loi sur la comptabilité — obligation 7") },
    ruleB: { statement: "Garder tout 7 ans ou 10 ans ; en TVA : 7 ans à partir du 1er janvier suivant", source: src("COMPTA", "Révisions — obligations comptables"), corroboratedBy: [src("TVA_SYL", "Conservation des livres et documents")] },
    period: "Toutes périodes", status: "A_VERIFIER",
    engineBehaviour: "Jovatax conseille la durée la plus longue (10 ans), marquée à vérifier.",
  },
  {
    id: "CONFLICT_DEDUCTIBILITE_VEHICULE", type: "RULE_CONFLICT", ruleIds: ["EXP_TAUX_DEDUCTIBILITE"],
    ruleA: { statement: "Tout ce qui est relatif aux véhicules : déductible à 50 %", source: src("COMPTA", "Taux de déductibilité") },
    ruleB: { statement: "Carburant déductible à 75 %", source: src("APP", "DEPENSES_INIT (TotalEnergies)") },
    period: "Toutes périodes", status: "A_VERIFIER",
    engineBehaviour: "Le taux saisi sur la dépense est conservé ; la dépense est marquée RULE_CONFLICT et à vérifier par un professionnel.",
  },
  {
    id: "CONFLICT_COTISATIONS_SOCIALES_TAUX", type: "RULE_CONFLICT", ruleIds: ["TAX_COTISATIONS_SOCIALES_ESTIMATION"],
    ruleA: { statement: "Estimation forfaitaire à 20,5 % du bénéfice", source: src("APP", "TAUX_COTIS") },
    ruleB: { statement: "Barème par tranches (19,65 % puis 14,16 %, 0 % au-delà d'un plafond), cotisations provisoires les 3 premières années", source: src("COMPTA", "Tableau indépendant / salarié (image, OCR partiel, montants anciens)") },
    period: "Non daté", status: "A_VERIFIER",
    engineBehaviour: "Estimation à 20,5 % conservée, statut ESTIMATE (ACCOUNTANT_REQUIRED en mode strict).",
  },
  {
    id: "CONFLICT_ONSS_PATRONAL_TAUX", type: "RULE_CONFLICT", ruleIds: ["ACC_SALAIRE_OUVRIER"],
    ruleA: { statement: "Cotisations patronales ouvriers 38,25 %", source: src("COMPTA", "Exercice salaire SPRL RECURE") },
    ruleB: { statement: "Cotisations patronales ouvriers 38,44 % (sur 108 %) ; employés 32,44 % ou 32,38 % ; autres taux dans les exercices (40,18 %, 42,0983 %, 32,98 %)", source: src("COMPTA", "Taux indicatifs ; Bonus salaires ; énoncés") },
    period: "Taux annuels", status: "A_VERIFIER",
    engineBehaviour: "Le taux patronal est un paramètre obligatoire : sans lui, MISSING_INFORMATION.",
  },
  {
    id: "CONFLICT_ISOC_TAUX", type: "RULE_CONFLICT", ruleIds: ["ACC_ISOC_TAUX"],
    ruleA: { statement: "Taux ISOC : 0 %, 25 %, 33,99 %", source: src("COMPTA", "Calcul du résultat IPP / ISOC") },
    ruleB: { statement: "Imposable = résultat × 34 %", source: src("COMPTA", "Calcul du résultat IPP / ISOC — conclusion") },
    period: "Non daté", status: "A_VERIFIER",
    engineBehaviour: "Aucun calcul ISOC automatique : ACCOUNTANT_REQUIRED.",
  },
  {
    id: "CONFLICT_IPP_TAUX_MINIMUM", type: "RULE_CONFLICT", ruleIds: ["IPP_BAREME_PROGRESSIF"],
    ruleA: { statement: "Progressivité démarrant à 25 % et atteignant 50 %", source: src("IPP_I", "Barèmes fiscaux") },
    ruleB: { statement: "Taux de l'IPP : de 0 % jusqu'à 50 % ; « pratiquement, l'IPP = revenu × 50 % »", source: src("COMPTA", "Calcul du résultat IPP / ISOC") },
    period: "Ex. imp. 2025", status: "A_VERIFIER",
    engineBehaviour: "Le barème détaillé (25-50 %) avec quotité exemptée est utilisé ; la simplification à 50 % n'est pas appliquée.",
  },
  {
    id: "ANOMALY_RENTE_CAPITALISEE_ARRONDI", type: "SOURCE_ANOMALY", ruleIds: ["IPP_RENTE_CAPITALISEE"],
    ruleA: { statement: "65.000 × 80 % × 1,5 % × 190/366 = 404,92", source: src("SOL_1504", "Ex. B1 — calcul") },
    ruleB: { statement: "Montant déclaré au code : 406,03", source: src("SOL_1504", "Ex. B1 — déclaration") },
    period: "Ex. imp. 2025", status: "A_VERIFIER",
    engineBehaviour: "Le moteur calcule 404,92 (formule).",
  },
  {
    id: "ANOMALY_COMPTA_EXERCICE_11", type: "SOURCE_ANOMALY", ruleIds: ["ACC_USAGE_PRIVE_EXCLU"],
    ruleA: { statement: "Électricité à 40 % professionnelle", source: src("COMPTA", "Exercice 11 — énoncé") },
    ruleB: { statement: "Calcul avec 1.258 × 0,60", source: src("COMPTA", "Exercice 11 — solution") },
    period: "—", status: "A_VERIFIER",
    engineBehaviour: "Le moteur applique la part professionnelle saisie (40 %).",
  },
  {
    id: "ANOMALY_COMPTA_RECAP_1_PRA", type: "SOURCE_ANOMALY", ruleIds: ["ACC_RESULTAT_SIMPLIFIE"],
    ruleA: { statement: "PRA = A + SI − SF = 317.750 + 69.500 − 75.865", source: src("COMPTA", "Exercice récapitulatif 1 — formule et données") },
    ruleB: { statement: "Résultat indiqué : PRA = 311.485, RN = 63.015 (le calcul exact donne 311.385 et 63.115)", source: src("COMPTA", "Exercice récapitulatif 1 — solution") },
    period: "—", status: "A_VERIFIER",
    engineBehaviour: "Le moteur applique la formule : PRA 311.385, RN 63.115.",
  },
  {
    id: "ANOMALY_QUOTIENT_CONJUGAL_EXERCICE", type: "SOURCE_ANOMALY", ruleIds: ["IPP_QUOTIENT_CONJUGAL"],
    ruleA: { statement: "Quotient conjugal : 30 % attribués au partenaire, plafond 13.050 €", source: src("IPP_II", "Le quotient conjugal") },
    ruleB: { statement: "Contribuable marié (profit 48.000 €) : impôt à répartir calculé sans quotient conjugal ni revenus du conjoint", source: src("SOL_0403", "Ex. 5") },
    period: "Ex. imp. 2025", status: "A_VERIFIER",
    engineBehaviour: "Sans revenu du partenaire : MISSING_INFORMATION, calcul sans quotient conjugal.",
  },
  {
    id: "CONFLICT_TVA_SEUIL_MENSUEL", type: "RULE_CONFLICT", ruleIds: ["VAT_PERIODICITE"],
    ruleA: { statement: "Déclaration trimestrielle possible sous 500.000 € de chiffre d'affaires HTVA par an", source: src("COMPTA", "La déclaration TVA") },
    ruleB: { statement: "Déclaration mensuelle obligatoire au-delà de 1.000.000 € HTVA ; trimestrielle possible en dessous", source: src("TVA_SYL", "Régimes de dépôt") },
    period: "Non daté (support B de 2015)", status: "A_VERIFIER",
    engineBehaviour: "≤ 500.000 € : trimestrielle ; > 1.000.000 € : mensuelle ; entre les deux : mensuelle par prudence et statut RULE_CONFLICT.",
  },
  {
    id: "CONFLICT_TVA_FORFAIT_PLAFOND", type: "RULE_CONFLICT", ruleIds: ["VAT_REGIME_FORFAITAIRE"],
    ruleA: { statement: "Régime forfaitaire si chiffre d'affaires inférieur à 500.000 € HTVA (620.000 € pour un pompiste)", source: src("COMPTA", "Le code TVA (1971) ; récapitulatif") },
    ruleB: { statement: "Régime forfaitaire exclu si le chiffre d'affaires de l'année précédente dépasse 750.000 € HTVA", source: src("TVA_SYL", "Conditions d'application du forfait") },
    period: "Non daté (support B de 2015)", status: "A_VERIFIER",
    engineBehaviour: "≤ 500.000 € : éligibilité possible (à vérifier) ; entre 500.000 et 750.000 € : RULE_CONFLICT ; au-delà : exclu.",
  },
  {
    id: "CONFLICT_TVA_ESCOMPTE", type: "RULE_CONFLICT", ruleIds: ["VAT_ESCOMPTE_EMBALLAGES", "VAT_BASE_IMPOSABLE"],
    ruleA: { statement: "L'escompte ferme réduit la base TVA (l'escompte conditionnel est traité à part)", source: src("COMPTA", "Écritures types — escompte ferme et conditionnel") },
    ruleB: { statement: "Que le client en bénéficie ou pas, l'escompte est toujours déduit de la base", source: src("TVA_SYL", "La base imposable — l'escompte") },
    period: "Non daté (support B de 2015)", status: "A_VERIFIER",
    engineBehaviour: "Escompte pris : déduit. Escompte conditionnel non pris : les deux bases sont calculées, la base sans escompte est retenue par prudence, statut RULE_CONFLICT.",
  },
  {
    id: "ANOMALY_TVA_FRANCHISE_SEUIL", type: "SOURCE_ANOMALY", ruleIds: ["VAT_FRANCHISE"],
    ruleA: { statement: "Franchise jusqu'à 25.000 € HTVA (5.580 € jusqu'au 31/3/2014)", source: src("TVA_SYL", "Les assujettis franchisés") },
    ruleB: { statement: "Franchise réservée à un chiffre d'affaires ne dépassant pas 5.580 € HTVA", source: src("TVA_SYL", "Le régime de la franchise") },
    period: "À partir du 1/4/2014", status: "A_VERIFIER",
    engineBehaviour: "Le moteur applique le montant daté le plus récent (25.000 €) ; le second passage reprend l'ancien montant.",
  },
  {
    id: "ANOMALY_TVA_CADRES", type: "SOURCE_ANOMALY", ruleIds: ["VAT_DECLARATION_CADRES"],
    ruleA: { statement: "8 cadres ; cadre VIII = renseignements sur la personne qui a rédigé la déclaration", source: src("TVA_SYL", "Présentation de la déclaration périodique") },
    ruleB: { statement: "Cadre VIII = listing clients « néant » ; cadre IX = date et signature", source: src("F625", "Verso du formulaire") },
    period: "Formulaire 625 (2011/2013)", status: "A_VERIFIER",
    engineBehaviour: "Le moteur suit le formulaire (9 cadres). Aucun montant n'est concerné.",
  },
  {
    id: "ANOMALY_TVA_RESTAURANT_PROTOTYPE", type: "SOURCE_ANOMALY", ruleIds: ["VAT_DEDUCTION_EXCLUSIONS"],
    ruleA: { statement: "TVA des repas clients récupérée (TVA × part déductible)", source: src("APP", "DEPENSES_INIT et calcul `tva × deduct`") },
    ruleB: { statement: "La TVA sur la nourriture, les boissons, le logement et les frais de réception n'est pas déductible", source: src("TVA_SYL", "T.V.A. non déductibles") },
    period: "—", status: "A_VERIFIER",
    engineBehaviour: "Le moteur suit la règle documentée : TVA récupérable 0 sur ces dépenses. La déductibilité à l'impôt (69 %) n'est pas modifiée.",
  },
  {
    id: "CONFLICT_TVA_GRILLE_PRORATA", type: "RULE_CONFLICT", ruleIds: ["VAT_GRILLES_ENTREE", "VAT_VEHICULE_50"],
    ruleA: { statement: "Les grilles 81, 82 et 83 comprennent aussi les achats affectés aux opérations exemptées sans droit à déduction", source: src("GRILLE_TVA", "Cadre III — grilles 81 à 83") },
    ruleB: { statement: "Assujetti mixte (prorata 70 %), dépense de 2.000 € : grille 82 ou 83 = 1.547 € (2.000 × 70 % + 147)", source: src("TVA_SYL", "Règle des 50 % et assujetti mixte — exemple chiffré") },
    period: "Non daté", status: "A_VERIFIER",
    engineBehaviour: "TVA déductible identique dans les deux lectures (147 €). Grille : montant complet retenu (2.273 €), l'autre lecture est fournie en variante, statut RULE_CONFLICT.",
  },
  
  {
    id: "CONFLICT_ISOC_RDT_TAUX", type: "RULE_CONFLICT", ruleIds: ["ISOC_RDT"],
    ruleA: { statement: "Déduction RDT = 100 % des dividendes nets éligibles", source: src("ISOC_SYL", "§5.1 RDT") },
    ruleB: { statement: "Nouvelle réforme : 95 % déductible, 5 % reste imposable", source: src("ISOC_RDT", "Avantage fiscal — nouvelle réforme") },
    period: "Corpus 2026", status: "A_VERIFIER",
    engineBehaviour: "Pas de taux inventé : RDT éligibilité calculée ; montant déduit non confirmé → ESTIMATE + ACCOUNTANT_REQUIRED si montant demandé.",
  }

];

export const conflictById = (id) => CONFLICTS.find((c) => c.id === id);
