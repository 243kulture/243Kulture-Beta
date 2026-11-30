// @ts-check
import { defineRule } from "./rule.js";
import { src } from "./sources.js";

const T = ["vat.test.js"];

export const VAT_RULES = [
  defineRule({
    id: "VAT_TAUX_BELGES", domain: "VAT", category: "taux",
    rule: "Taux de TVA belges utilisés par Jovatax : 21 % (taux normal), 12 %, 6 %, 0 %.",
    calculation: { formula: "HT × taux", params: { rates: [0, 6, 12, 21], standard: 21 } },
    conditions: ["12 % : horeca notamment ; 6 % : certains biens de première nécessité, rénovation de logements anciens"],
    confidence: "MEDIUM", requiresVerification: false,
    sourceInternal: [src("APP", "Sélecteur de taux des factures et dépenses"), src("COMPTA", "Exercices à 21 % et 6 %")], tests: T,
  }),
  defineRule({
    id: "VAT_EXTRACTION_TTC", domain: "VAT", category: "calcul",
    rule: "Depuis un montant TVA comprise : HT = TTC / (1 + taux), TVA = TTC − HT.",
    calculation: { formula: "HT = TTC / (1 + t)", params: {} },
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Écritures types — Achats (MT_HTVA = MT_TVAC / 1,21)")], tests: T,
  }),
  defineRule({
    id: "VAT_COLLECTEE_VENTES", domain: "VAT", category: "collectee",
    rule: "La TVA sur les ventes est toujours due, avec ou sans facture (ticket de caisse compris).",
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Journal des sorties")], tests: T,
  }),
  defineRule({
    id: "VAT_DEDUCTION_FACTURE", domain: "VAT", category: "deductible",
    rule: "Sans facture, la TVA d'un achat n'est pas récupérable.",
    conditions: ["Facture au nom de l'entreprise", "Achat pour l'activité"],
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Journal des entrées")], tests: T,
  }),
  defineRule({
    id: "VAT_DEDUCTION_USAGE_PRO", domain: "VAT", category: "deductible",
    rule: "La TVA d'un bien à usage mixte n'est récupérable que pour la part professionnelle ; un bien privé n'ouvre aucun droit.",
    calculation: { formula: "TVA × part professionnelle", params: {} },
    confidence: "MEDIUM", requiresVerification: true,
    sourceInternal: [src("COMPTA", "Exercice récapitulatif — voiture à 40 % professionnelle")], tests: T,
  }),
  defineRule({
    id: "VAT_LIMITATIONS_SPECIFIQUES", domain: "VAT", category: "deductible",
    rule: "Certaines dépenses (véhicules, restaurants, représentation) peuvent faire l'objet de limitations propres de déduction de TVA.",
    conditions: ["Catégorie véhicule, carburant, restaurant, réception"],
    confidence: "LOW", requiresVerification: true,
    sourceInternal: [src("APP", "Dépenses carburant et repas client"), src("COMPTA", "Taux de déductibilité (fiscaux, pas TVA)")], tests: T,
  }),
  defineRule({
    id: "VAT_SOLDE_DECLARATION", domain: "VAT", category: "declaration",
    rule: "Solde TVA = TVA sur les ventes − TVA récupérable sur les achats ; positif : à payer, négatif : à récupérer.",
    calculation: { formula: "collectée − déductible", params: {} },
    confidence: "HIGH", sourceInternal: [src("COMPTA", "Déclaration TVA ; Exercices 2 et récapitulatif")], tests: T,
  }),
  defineRule({
    id: "VAT_PERIODICITE", domain: "VAT", category: "declaration",
    rule: "Déclaration mensuelle, ou trimestrielle sous un plafond de chiffre d'affaires ; dépôt au plus tard le 20 du mois qui suit la période.",
    calculation: { formula: "trimestriel si CA HTVA ≤ plafond", params: { quarterlyThreshold: 500000, quarterlyThresholdAlt: 1000000, dueDay: 20 } },
    confidence: "LOW", requiresVerification: true,
    sourceInternal: [src("COMPTA", "La déclaration TVA", "Plafond à confirmer"), src("APP", "Échéance TVA T3 au 20 octobre"), src("TVA_SYL", "Régimes de dépôt — déclaration mensuelle / trimestrielle")], tests: T,
    conflicts: ["CONFLICT_TVA_SEUIL_MENSUEL"],
  }),
  defineRule({
    id: "VAT_PROVISION_PAIEMENT", domain: "VAT", category: "declaration",
    rule: "Le montant à verser tient compte des acomptes déjà payés et du solde estimé de la période suivante ; une provision insuffisante entraîne des intérêts.",
    confidence: "MEDIUM", sourceInternal: [src("COMPTA", "Remarque sur la déclaration TVA")], tests: T,
  }),
  defineRule({
    id: "VAT_INTRACOM_EXPORT", domain: "VAT", category: "operations_particulieres",
    rule: "La TVA est due dans le pays de consommation : pas de TVA belge sur une exportation ; les achats dans l'UE consommés en Belgique sont déclarés au listing intracommunautaire.",
    conditions: ["Opérations intracommunautaires : listing mensuel ou trimestriel, pour le 20 du mois suivant"],
    exceptions: ["Vente à un particulier d'un autre État membre : régime à vérifier"],
    confidence: "MEDIUM", requiresVerification: true,
    sourceInternal: [src("COMPTA", "Listing intracommunautaire"), src("TVA_SYL", "Les exportations ; relevé des opérations intracommunautaires")], tests: T,
  }),
  defineRule({
    id: "VAT_LISTING_CLIENTS", domain: "VAT", category: "declaration",
    rule: "Listing annuel des clients assujettis (numéro de TVA, total HTVA, total TVA) à déposer pour le 31 mars de l'année suivante. Les clients dont le total annuel ne dépasse pas 250 € HTVA n'y figurent pas.",
    calculation: { formula: "regroupement par numéro de TVA, total > seuil", params: { dueMonthDay: "03-31", minTotal: 250 } },
    exceptions: ["Aucun client à reprendre : case « néant » cochée dans la dernière déclaration de l'année"],
    confidence: "MEDIUM", sourceInternal: [src("COMPTA", "Listing annuel des clients assujettis"), src("TVA_SYL", "La liste des clients assujettis"), src("F625", "Cadre VIII — listing clients néant")], tests: T,
  }),
  defineRule({
    id: "VAT_REGIME_FORFAITAIRE", domain: "VAT", category: "regime",
    rule: "Un régime forfaitaire peut s'appliquer selon l'activité (ex. coiffeurs, boulangers), le chiffre d'affaires et la forme juridique.",
    calculation: { formula: "éligibilité", params: { turnoverCap: 500000, turnoverCapAlt: 750000, maxInvoicedShare: 0.25 } },
    conditions: ["Activité reprise dans la liste des forfaits", "Personne physique ou petite société de personnes", "Au plus 25 % du chiffre d'affaires avec obligation de facturer"],
    confidence: "LOW", requiresVerification: true,
    sourceInternal: [src("COMPTA", "Le code TVA (1971)"), src("TVA_SYL", "Le régime du forfait — conditions d'application")], tests: T,
    conflicts: ["CONFLICT_TVA_FORFAIT_PLAFOND"],
  }),
  defineRule({
    id: "VAT_NOTES_CREDIT", domain: "VAT", category: "operations_particulieres",
    rule: "Une note de crédit émise diminue le chiffre d'affaires et la TVA due ; une note de débit émise les augmente.",
    confidence: "MEDIUM", requiresVerification: true,
    sourceInternal: [src("COMPTA", "Règle 9 ; Exercice 14"), src("COMPTA", "Section Documents (formulation inverse)"), src("GRILLE_TVA", "Grilles 49, 64, 85 et 63 : notes de crédit = corrections négatives")], tests: T,
    conflicts: ["CONFLICT_NOTE_CREDIT_SENS"],
  }),
  defineRule({
    id: "VAT_ESCOMPTE_EMBALLAGES", domain: "VAT", category: "operations_particulieres",
    rule: "L'escompte ferme réduit la base TVA ; les emballages consignés ne supportent pas de TVA tant qu'ils sont restitués ; les intérêts de retard facturés sont sans TVA.",
    confidence: "MEDIUM", sourceInternal: [src("COMPTA", "Écritures types — escompte, emballages, intérêts de retard")], tests: T,
    conflicts: ["CONFLICT_TVA_ESCOMPTE"],
  }),
];
