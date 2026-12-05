// @ts-check
import { defineRule } from "./rule.js";
import { src } from "./sources.js";

export const EXPENSE_RULES = [
  defineRule({
    id: "EXP_CONDITIONS_DEDUCTIBILITE", domain: "EXPENSE", category: "deductibilite",
    rule: "Une dépense est prise en compte si elle est liée à l'activité, limitée à la part professionnelle, payée pendant l'année et justifiée.",
    conditions: ["lien avec l'activité", "part professionnelle", "année de paiement", "justificatif"],
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Les frais réels — quatre conditions"), src("COMPTA", "Conditions de déductibilité")], tests: ["expense.test.js"],
  }),
  defineRule({
    id: "EXP_TAUX_DEDUCTIBILITE", domain: "EXPENSE", category: "deductibilite",
    rule: "Déductibilité fiscale en général à 100 % ; restaurants et frais de représentation avec des clients à 69 % ; frais de véhicule limités.",
    calculation: { formula: "montant HT × taux", params: { default: 1, restaurant: 0.69, vehicle: 0.5 } },
    conditions: ["Ne s'applique qu'à la déclaration fiscale, pas à la comptabilité"],
    confidence: "MEDIUM", requiresVerification: true,
    sourceInternal: [src("COMPTA", "Taux de déductibilité"), src("APP", "Données de dépenses : repas 69 %, carburant 75 %")], tests: ["expense.test.js"],
    conflicts: ["CONFLICT_DEDUCTIBILITE_VEHICULE"],
  }),
  defineRule({
    id: "EXP_CATEGORIES", domain: "EXPENSE", category: "classification",
    rule: "Catégories de frais professionnels : services et biens divers (restaurants, déplacements, énergie, télécom, assurances, loyers, fournitures, formation) et investissements (matériel, véhicules, immeubles).",
    calculation: { formula: "mapping mots-clés", params: {} },
    confidence: "MEDIUM", sourceInternal: [src("COMPTA", "Frais professionnels directs et indirects ; Différentes catégories")], tests: ["expense.test.js"],
  }),
  defineRule({
    id: "EXP_JUSTIFICATIF", domain: "EXPENSE", category: "preuve",
    rule: "Les justificatifs (facture, reçu, ticket pour petits montants) ne sont pas joints à la déclaration mais doivent être conservés et présentés en cas de contrôle.",
    confidence: "HIGH", sourceInternal: [src("IPP_I", "La preuve de ces dépenses")], tests: ["expense.test.js"],
  }),
];

export const INVOICE_RULES = [
  defineRule({
    id: "INV_NUMERO_ENTREPRISE", domain: "INVOICE", category: "mentions",
    rule: "Pour un client professionnel belge, le numéro d'entreprise (BE0 + 9 chiffres) est requis.",
    calculation: { formula: "/^BE0\\d{3}\\.?\\d{3}\\.?\\d{3}$/", params: {} },
    confidence: "MEDIUM", sourceInternal: [src("APP", "numeroEntrepriseValide")], tests: ["invoice.test.js"],
  }),
  defineRule({
    id: "INV_PEPPOL_B2B", domain: "INVOICE", category: "transmission",
    rule: "Entre assujettis belges, la facture électronique passe par le réseau Peppol.",
    validFrom: "2026-01-01",
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("APP", "Aide du champ numéro d'entreprise")], tests: ["invoice.test.js"],
  }),
  defineRule({
    id: "INV_MENTIONS_JOURNAL", domain: "INVOICE", category: "mentions",
    rule: "Chaque vente et chaque achat s'enregistre avec la date, le montant HTVA, la référence de la pièce, le taux et le montant de TVA.",
    calculation: { formula: "champs requis", params: { required: ["date", "ht", "reference", "tauxTva", "tva"] } },
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Journal des entrées / sorties")], tests: ["invoice.test.js"],
  }),
  defineRule({
    id: "INV_ECHEANCE_DEFAUT", domain: "INVOICE", category: "paiement",
    rule: "Échéance par défaut d'une facture Jovatax : 30 jours.",
    calculation: { formula: "date + 30 jours", params: { days: 30 } },
    confidence: "HIGH", sourceInternal: [src("APP", "finaliserFacture")], tests: ["invoice.test.js"],
  }),
  defineRule({
    id: "INV_INTERETS_RETARD", domain: "INVOICE", category: "paiement",
    rule: "Des intérêts de retard peuvent être facturés au client, sans TVA.",
    confidence: "MEDIUM", sourceInternal: [src("COMPTA", "Bonus intérêts de retard")], tests: ["invoice.test.js"],
  }),
];

export const TAX_RULES = [
  defineRule({
    id: "TAX_COTISATIONS_SOCIALES_ESTIMATION", domain: "TAX", category: "cotisations",
    rule: "Les cotisations sociales d'indépendant sont estimées à environ 20,5 % du revenu professionnel net, payées par trimestre.",
    taxpayerTypes: ["independant", "profession_liberale"],
    calculation: { formula: "revenu net × taux", params: { rate: 0.205 } },
    exceptions: ["Cotisations provisoires les trois premières années", "Plafond de revenus au-delà duquel le taux baisse"],
    confidence: "LOW", requiresVerification: true,
    sourceInternal: [src("APP", "TAUX_COTIS"), src("COMPTA", "Image du tableau indépendant / salarié (OCR partiel, montants anciens)")], tests: ["tax.test.js"],
    conflicts: ["CONFLICT_COTISATIONS_SOCIALES_TAUX"],
  }),
  defineRule({
    id: "TAX_ECHEANCES_TRIMESTRE", domain: "TAX", category: "echeances",
    rule: "Échéances de l'indépendant : TVA le 20 du mois qui suit le trimestre, cotisations sociales en fin de trimestre, provision d'impôt jusqu'à l'avertissement-extrait de rôle.",
    confidence: "MEDIUM", sourceInternal: [src("APP", "ECHEANCES"), src("COMPTA", "Déclaration TVA")], tests: ["tax.test.js"],
  }),
  defineRule({
    id: "TAX_PROVISION_PRUDENTE", domain: "TAX", category: "provision",
    rule: "Tant que le profil est incomplet, la provision d'impôt reste une estimation prudente, arrondie à la hausse.",
    confidence: "MEDIUM", sourceInternal: [src("APP", "Accueil — « Estimation large »")], tests: ["tax.test.js"],
  }),
];

export const ADVISOR_RULES = [
  defineRule({
    id: "ADV_FRAIS_REELS_VS_FORFAIT", domain: "ADVISOR", category: "optimisation",
    rule: "Comparer frais réels et forfait et retenir la voie la moins imposée ; le trajet domicile-travail est le poste qui fait le plus souvent pencher vers les frais réels.",
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Choix entre frais forfaitaires et réels"), src("SOL_1102", "Ex. 2.4")], tests: ["advisor.test.js"],
  }),
  defineRule({
    id: "ADV_PROPOSITION_SIMPLIFIEE", domain: "ADVISOR", category: "verification",
    rule: "La proposition de déclaration simplifiée oublie souvent : dons, personnes à charge, frais de garde, prêt hypothécaire, rentes alimentaires, handicap, longs déplacements.",
    confidence: "HIGH", sourceInternal: [src("IPP_I", "Erreurs courantes des PDS")], tests: ["advisor.test.js"],
  }),
  defineRule({
    id: "ADV_DECLARER_MOBILIER_REMBOURSEMENT", domain: "ADVISOR", category: "optimisation",
    rule: "Déclarer ses dividendes permet de récupérer le précompte sur la tranche exonérée, et tout le précompte si les revenus restent sous la quotité exemptée.",
    confidence: "HIGH", sourceInternal: [src("IPP_IV", "Exemple de l'enfant mineur"), src("SOL_0104", "Ex. 2-3")], tests: ["advisor.test.js"],
  }),
  defineRule({
    id: "ADV_HAUSSE_CATEGORIE", domain: "ADVISOR", category: "alerte",
    rule: "Signaler une catégorie de dépenses en forte hausse par rapport à la période précédente.",
    calculation: { formula: "variation > seuil", params: { threshold: 0.5, minAmount: 50 } },
    confidence: "HIGH", sourceInternal: [src("APP", "Brief produit — alertes")], tests: ["advisor.test.js"],
  }),
  defineRule({
    id: "ADV_BAIL_MEUBLE_VENTILATION", domain: "ADVISOR", category: "optimisation",
    rule: "En location meublée, une ventilation mobilier/immeuble prévue dans le bail peut réduire l'impôt sur la partie mobilière.",
    confidence: "HIGH", sourceInternal: [src("IPP_IV", "Location de meubles — exemple b")], tests: ["advisor.test.js"],
  }),
];
