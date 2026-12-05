// @ts-check
/**
 * ISOC knowledge base — engine corpus only (syllabus / exercices / RDT / réserves / Liantis).
 * Client-facing IA must never see sourceInternal filenames (sanitizer).
 * Focus: PME path (taux réduit, RDT, réserves) personalized by legal form.
 */
import { defineRule } from "./rule.js";
import { src } from "./sources.js";

const T = ["isoc.test.js"];
/** Syllabus reference year for published PME rates (EI 2024 tables in 2026-2027 syllabus). */
const Y = 2024;

/** Entity types that pay ISOC (not IPM / not IPP). */
export const ISOC_ENTITY_TYPES = Object.freeze(["srl", "sprl", "sa", "sc", "snc", "scs", "commva", "societe"]);
/** Non-profit → Impôt des personnes morales, not ISOC (syllabus). */
export const IPM_ENTITY_TYPES = Object.freeze(["asbl", "aisbl", "fondation"]);
/** Natural person → IPP path, not ISOC. */
export const IPP_ENTITY_TYPES = Object.freeze(["personne_physique", "independant", "pp"]);

/**
 * Year-gated minimum director remuneration for reduced PME rate.
 * Syllabus EI 2024 table: 45 000 €. Liantis reform: 51 000 € from EI 2027.
 * @param {number} taxYear
 */
export function directorMinRemuneration(taxYear) {
  if (taxYear >= 2027) return { amount: 51000, source: "LIANTIS_EI_2027", published: true };
  return { amount: 45000, source: "SYLLABUS_EI_2024", published: true };
}

export const ISOC_RULES = [
  defineRule({
    id: "ISOC_SCOPE_ENTITY",
    domain: "ACCOUNTING",
    category: "impot_societes",
    taxYear: null,
    rule: "L'ISOC s'applique aux sociétés commerciales (SRL, SA, etc.). Une ASBL / fondation relève en principe de l'impôt des personnes morales (IPM), pas de l'ISOC. Une personne physique relève de l'IPP.",
    calculation: {
      formula: "route by legalForm",
      params: { isocForms: [...ISOC_ENTITY_TYPES], ipmForms: [...IPM_ENTITY_TYPES], ippForms: [...IPP_ENTITY_TYPES] },
    },
    confidence: "HIGH",
    sourceInternal: [src("ISOC_SYL", "Distinction ISOC / IPM")],
    tests: T,
  }),
  defineRule({
    id: "ISOC_TAUX_ORDINAIRE",
    domain: "ACCOUNTING",
    category: "impot_societes",
    taxYear: Y,
    rule: "Taux ordinaire de l'impôt des sociétés : 25 % sur l'intégralité du bénéfice imposable (à partir de l'exercice d'imposition 2021).",
    calculation: { formula: "BI × 25 %", params: { rate: 0.25, fromTaxYear: 2021 } },
    confidence: "HIGH",
    sourceInternal: [src("ISOC_SYL", "Chapitre 6 — taux EI 2024"), src("ISOC_RESULTAT", "Taux ISOC à partir de l'EI 2021")],
    tests: T,
  }),
  defineRule({
    id: "ISOC_TAUX_REDUIT_PME",
    domain: "ACCOUNTING",
    category: "impot_societes",
    taxYear: Y,
    rule: "PME : taux réduit de 20 % sur la première tranche de 100 000 € de bénéfice imposable ; 25 % au-delà, si toutes les conditions du taux réduit sont remplies.",
    calculation: {
      formula: "min(BI, 100000) × 20 % + max(0, BI − 100000) × 25 %",
      params: { reducedRate: 0.2, ordinaryRate: 0.25, bracket: 100000 },
    },
    confidence: "HIGH",
    sourceInternal: [src("ISOC_SYL", "§6.1–6.4 taux réduit PME"), src("ISOC_EX1", "Taux réduit PME — calcul")],
    tests: T,
  }),
  defineRule({
    id: "ISOC_PME_CONDITIONS",
    domain: "ACCOUNTING",
    category: "impot_societes",
    taxYear: Y,
    rule: "Conditions cumulatives du taux réduit PME : société PME (art. 1:24 CSA), rémunération minimale d'un dirigeant personne physique, dividendes ≤ 13 % du capital libéré, pas holding/financier exclu, participations ≤ 50 % de l'actif (sauf filiale opérationnelle).",
    calculation: {
      formula: "gates",
      params: {
        pmeWorkersMax: 50,
        pmeTurnoverMax: 9000000,
        pmeBalanceMax: 4500000,
        autoLargeWorkers: 100,
        dividendCapShareOfCapital: 0.13,
        directorMinRemSyllabus: 45000,
        directorMinRemEi2027: 51000,
      },
    },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [src("ISOC_SYL", "§6.2–6.3 conditions taux réduit + critères PME"), src("LIANTIS_ISOC_REFORM", "Rémunération minimale 51 000 € EI 2027")],
    tests: T,
  }),
  defineRule({
    id: "ISOC_CCC",
    domain: "ACCOUNTING",
    category: "impot_societes",
    taxYear: Y,
    rule: "Contribution complémentaire de crise : majoration de 3 % de l'ISOC brut (ISOC total = ISOC brut × 1,03), encore présentée comme en vigueur pour l'EI 2024 dans le corpus.",
    calculation: { formula: "ISOC_brut × 1,03", params: { rate: 0.03, factor: 1.03 } },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [src("ISOC_SYL", "§6.5 CCC art. 463bis")],
    tests: T,
  }),
  defineRule({
    id: "ISOC_RDT",
    domain: "ACCOUNTING",
    category: "impot_societes",
    taxYear: Y,
    rule: "Régime RDT : déduction des dividendes reçus éligibles (participation ≥ 10 % ou valeur ≥ 2 500 000 €, détention ≥ 1 an, société distributrice normalement taxée). Uniquement pour les sociétés (pas l'IPP).",
    calculation: {
      formula: "déduction RDT sur dividendes éligibles",
      params: {
        participationMin: 0.1,
        valueMin: 2500000,
        holdingYearsMin: 1,
        // Syllabus / exercices : 100 % ; fiche RDT « nouvelle réforme » : 95 % → conflit documenté
        deductionRateSyllabus: 1,
        deductionRateReformNote: 0.95,
      },
    },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [src("ISOC_SYL", "§5.1 RDT 100 %"), src("ISOC_RDT", "Réforme 95 % / 5 % imposable"), src("ISOC_EX1", "Éligibilité RDT")],
    tests: T,
    conflicts: ["CONFLICT_ISOC_RDT_TAUX"],
  }),
  defineRule({
    id: "ISOC_RESERVE_LEGALE",
    domain: "ACCOUNTING",
    category: "affectation",
    taxYear: null,
    rule: "Réserve légale : affecter 5 % du bénéfice chaque année jusqu'à atteindre 10 % du capital ; non distribuable.",
    calculation: { formula: "min(5 % × bénéfice, 10 % × capital − réserve existante)", params: { rate: 0.05, capShare: 0.1 } },
    confidence: "HIGH",
    sourceInternal: [src("ISOC_RESERVES", "Réserve légale"), src("COMPTA", "Écritures réserve légale")],
    tests: T,
  }),
  defineRule({
    id: "ISOC_RESERVES_TYPES",
    domain: "ACCOUNTING",
    category: "affectation",
    taxYear: null,
    rule: "Réserves visibles (légale, indisponible, disponible) vs non visibles (occulte, latente). Seules les réserves disponibles déjà imposées sont distribuables sous conditions légales.",
    calculation: {
      formula: "classification",
      params: {
        visible: ["legale", "indisponible", "disponible"],
        invisible: ["occulte", "latente"],
        distributable: ["disponible"],
      },
    },
    confidence: "HIGH",
    sourceInternal: [src("ISOC_RESERVES", "Tableau des réserves")],
    tests: T,
  }),
  defineRule({
    id: "ISOC_ATN_EXCESS_PME",
    domain: "ACCOUNTING",
    category: "impot_societes",
    taxYear: null,
    rule: "À partir de l'exercice d'imposition 2027 : si les avantages de toute nature forfaitaires des dirigeants dépassent 20 % de leur rémunération totale, une petite société peut perdre le taux réduit ISOC.",
    calculation: { formula: "ATN / rémunération totale ≤ 20 %", params: { atnShareMax: 0.2, fromTaxYear: 2027 } },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [src("LIANTIS_ISOC_REFORM", "ATN excessifs et perte du taux réduit")],
    tests: T,
  }),
  defineRule({
    id: "ISOC_SCHEMA_DEDUCTIONS",
    domain: "ACCOUNTING",
    category: "impot_societes",
    taxYear: Y,
    rule: "Ordre des déductions fiscales : RDT → revenus d'innovation → DPI → DCR → pertes antérieures (ordre imposé, non libre).",
    calculation: {
      formula: "ordre fixe",
      params: { order: ["RDT", "innovation", "DPI", "DCR", "pertes_anterieures"] },
    },
    confidence: "HIGH",
    sourceInternal: [src("ISOC_EX2", "Ordre des déductions"), src("ISOC_SYL", "Schéma détermination")],
    tests: T,
  }),
];