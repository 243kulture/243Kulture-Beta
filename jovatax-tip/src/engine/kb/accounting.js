// @ts-check
import { defineRule } from "./rule.js";
import { src } from "./sources.js";

const T = ["accounting.test.js"];

export const ACCOUNTING_RULES = [
  defineRule({
    id: "ACC_PETITE_ENTREPRISE", domain: "ACCOUNTING", category: "regime",
    rule: "Comptabilité simplifiée permise (pas obligatoire) pour un indépendant personne physique, une SNC ou une SCS dont le chiffre d'affaires HTVA ne dépasse pas le plafond.",
    calculation: { formula: "CA HTVA ≤ plafond", params: { turnoverCap: 500000, fuelStationCap: 620000, eligibleForms: ["personne_physique", "snc", "scs"] } },
    exceptions: ["Société à responsabilité limitée : comptabilité complète"],
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("COMPTA", "Définition comptable de la petite entreprise ; Applications A à E")], tests: T,
  }),
  defineRule({
    id: "ACC_OBLIGATIONS", domain: "ACCOUNTING", category: "obligations",
    rule: "Tenir au moins trois journaux (entrées, sorties, financier), enregistrer sans retard, justifier chaque opération, inventaire annuel, écritures irréversibles, conservation des pièces.",
    calculation: { formula: "checklist", params: { journals: ["entrees", "sorties", "financier"] } },
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("COMPTA", "Loi sur la comptabilité ; Révisions")], tests: T,
    conflicts: ["CONFLICT_CONSERVATION_DUREE"],
  }),
  defineRule({
    id: "ACC_RESULTAT_SIMPLIFIE", domain: "ACCOUNTING", category: "resultat",
    rule: "Résultat net = chiffre d'affaires − (achats + stock initial − stock final) − frais professionnels − amortissements, toujours hors TVA.",
    calculation: { formula: "RN = CA − (A + SI − SF) − FP − amortissements", params: {} },
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Les 10 règles du calcul du résultat ; Exercices 1 à 14 ; récapitulatif")], tests: T,
    conflicts: ["ANOMALY_COMPTA_RECAP_1_PRA"],
  }),
  defineRule({
    id: "ACC_HORS_TVA", domain: "ACCOUNTING", category: "resultat",
    rule: "La TVA n'entre jamais dans le calcul du résultat.",
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Règle 3")], tests: T,
  }),
  defineRule({
    id: "ACC_NOTES_CREDIT_DEBIT", domain: "ACCOUNTING", category: "resultat",
    rule: "Le résultat augmente des notes de débit émises et des notes de crédit reçues, et diminue des notes de crédit émises et des notes de débit reçues.",
    calculation: { formula: "CA = ventes + ND émises − NC émises ; A = achats + ND reçues − NC reçues", params: {} },
    confidence: "MEDIUM", sourceInternal: [src("COMPTA", "Règle 9 ; Exercice 14")], tests: T,
    conflicts: ["CONFLICT_NOTE_CREDIT_SENS"],
  }),
  defineRule({
    id: "ACC_COEFFICIENT_ADMINISTRATIF", domain: "ACCOUNTING", category: "resultat",
    rule: "Dans certains secteurs, le chiffre d'affaires est fixé par un coefficient imposé appliqué au prix de revient des achats.",
    calculation: { formula: "CA = k × PRA", params: {} },
    confidence: "LOW", requiresVerification: true, sourceInternal: [src("COMPTA", "Règle 10 ; Exercices 12-13")], tests: T,
  }),
  defineRule({
    id: "ACC_INVESTISSEMENT_VS_CHARGE", domain: "ACCOUNTING", category: "classification",
    rule: "Une dépense importante dont la durée de vie dépasse un an est un investissement (immobilisation, amortie) ; sinon c'est une charge de l'année.",
    conditions: ["Dépense importante", "Durée de vie > 1 an"],
    calculation: { formula: "investissement si (importante ET vie > 1 an)", params: { materialityHint: null } },
    confidence: "MEDIUM", requiresVerification: true,
    sourceInternal: [src("COMPTA", "Notion d'amortissement ; Règle 8", "Seuil de « grosse dépense » non chiffré")], tests: T,
  }),
  defineRule({
    id: "ACC_AMORTISSEMENT_LINEAIRE", domain: "ACCOUNTING", category: "amortissement",
    rule: "Amortissement annuel = valeur d'achat HTVA / nombre d'années de vie estimée.",
    calculation: {
      formula: "valeur HTVA / durée",
      params: { typicalLives: { informatique: 3, telephone: 3, mobilier: 5, materiel: 5, vehicule: 5, immeuble: 25 } },
    },
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Notion d'amortissement ; Exercices 9-10"), src("IPP_I", "Amortissement de l'ordinateur en 3 ans")], tests: T,
  }),
  defineRule({
    id: "ACC_USAGE_PRIVE_EXCLU", domain: "ACCOUNTING", category: "classification",
    rule: "Seule la part professionnelle d'une dépense est prise en compte ; un bien à usage privé (bateau de plaisance, mobilhome de vacances) n'est ni charge ni amortissement.",
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Règle 7 ; Exercices 6, 8, 11")], tests: T,
  }),
  defineRule({
    id: "ACC_PLAN_COMPTABLE", domain: "ACCOUNTING", category: "journal",
    rule: "Comptes utilisés : 604 achats de marchandises, 61 services et biens divers, 62 rémunérations, 63 amortissements, 2x immobilisations, 411 TVA à récupérer, 451 TVA à payer, 400 clients, 440 fournisseurs, 550 banque, 70 chiffre d'affaires.",
    calculation: { formula: "mapping", params: { purchase: "604", services: "61", payroll: "62", depreciation: "630", fixedAsset: "2", vatDeductible: "411", vatPayable: "451", customers: "400", suppliers: "440", bank: "550", sales: "700" } },
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Écritures types ; Tableau des charges et produits")], tests: T,
  }),
  defineRule({
    id: "ACC_CREANCE_DOUTEUSE", domain: "ACCOUNTING", category: "operations",
    rule: "Créance douteuse : transfert en 407 ; réduction de valeur actée sur le montant hors TVA ; en cas de perte, la TVA correspondante est récupérable.",
    confidence: "MEDIUM", sourceInternal: [src("COMPTA", "Créance douteuse")], tests: T,
  }),
  defineRule({
    id: "ACC_SALAIRE_OUVRIER", domain: "ACCOUNTING", category: "remuneration",
    rule: "Salaire ouvrier : ONSS personnelle de 13,07 % sur 108 % du brut ; précompte professionnel sur le brut moins ONSS ; cotisation patronale selon le taux applicable.",
    calculation: { formula: "net = (brut − 13,07 % × 108 % brut) × (1 − taux PP)", params: { workerBase: 1.08, employeeOnss: 0.1307 } },
    confidence: "LOW", requiresVerification: true, sourceInternal: [src("COMPTA", "Écriture-type pour les salaires ; taux actualisés")], tests: T,
    conflicts: ["CONFLICT_ONSS_PATRONAL_TAUX"],
  }),
  defineRule({
    id: "ACC_RESERVE_LEGALE", domain: "ACCOUNTING", category: "affectation",
    rule: "Société : au moins 1/20 du bénéfice net affecté à la réserve légale jusqu'à ce qu'elle atteigne 1/10 du capital souscrit.",
    calculation: { formula: "min(5 % bénéfice, 10 % capital − réserve)", params: { rate: 0.05, capShare: 0.1 } },
    taxpayerTypes: ["dirigeant"],
    confidence: "MEDIUM", requiresVerification: true, sourceInternal: [src("COMPTA", "Écritures réserve légale ; Avis CNC ; réserve de liquidation")], tests: T,
  }),
  defineRule({
    id: "ACC_TANTIEME_DIVIDENDE", domain: "ACCOUNTING", category: "affectation",
    rule: "Pour la société, un tantième est une charge déductible et un revenu professionnel du dirigeant ; un dividende n'est pas déductible et subit le précompte mobilier.",
    taxpayerTypes: ["dirigeant"],
    confidence: "MEDIUM", sourceInternal: [src("COMPTA", "Un tantième ? Ou un dividende ?")], tests: T,
  }),
  defineRule({
    id: "ACC_REGULARISATIONS", domain: "ACCOUNTING", category: "cloture",
    rule: "En fin d'exercice, une charge ou un produit couvrant plusieurs exercices est régularisé au prorata (charges/produits à reporter).",
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Régularisation de produits et de charges")], tests: T,
  }),
  defineRule({
    id: "ACC_ISOC_TAUX", domain: "ACCOUNTING", category: "impot_societes",
    rule: "Le bénéfice d'une société est soumis à l'impôt des sociétés.",
    calculation: { formula: "bénéfice × taux", params: { mentionedRates: [0, 0.25, 0.3399] } },
    taxpayerTypes: ["dirigeant"],
    confidence: "LOW", requiresVerification: true, sourceInternal: [src("COMPTA", "Calcul du résultat IPP / ISOC", "Taux mentionnés hétérogènes")], tests: T,
    conflicts: ["CONFLICT_ISOC_TAUX"],
  }),
];
