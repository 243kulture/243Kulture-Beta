// @ts-check
/**
 * Belgian IPP reform (loi 15 juillet 2026) — year-gated facts from Liantis only.
 * Never invent intermediate rates/amounts not published on the source page.
 * ISOC / corporate-tax reform is intentionally out of scope until dedicated docs arrive.
 */
import { defineRule } from "./rule.js";
import { src } from "./sources.js";

const T = ["ipp-reform.test.js"];
const LIANTIS = () => src("LIANTIS_IPP_REFORM", "Réforme IPP — calendrier et quotité exemptée");

/**
 * Quotité exemptée — base amounts published on Liantis (exercice d'imposition).
 * Intermediate EI 2028–2030 steps exist in law but amounts are NOT on the Liantis page → not stored here.
 * @type {Readonly<Record<number, number>>}
 */
export const LIANTIS_QE_BASE_BY_TAX_YEAR = Object.freeze({
  2026: 10910,
  2027: 11550,
  2031: 15600,
});

/** EI where Liantis states QE rises in five steps but does not publish the step amount. */
export const LIANTIS_QE_INTERMEDIATE_YEARS = Object.freeze([2028, 2029, 2030]);

/**
 * Déduction entrepreneuriale (indépendants) — amounts published on Liantis.
 * @type {Readonly<Record<number, { rate: number, maxBase: number }>>}
 */
export const LIANTIS_ENTREPRENEURIAL_DEDUCTION = Object.freeze({
  2028: { rate: 0.1, maxBase: 311 },
  2030: { rate: 0.1, maxBase: 415 },
});

/** First EI of progressive marital-quotient reduction (schedule amounts not published). */
export const LIANTIS_QUOTIENT_CONJUGAL_REFORM_FROM = 2027;
/** EI where Liantis states marital quotient is halved (exact engine param not published → gate only). */
export const LIANTIS_QUOTIENT_CONJUGAL_HALF_BY = 2030;
/** EI where single-parent supplement is limited to persons truly living alone with children. */
export const LIANTIS_SINGLE_PARENT_STRICT_FROM = 2030;
/** EI where unemployment tax reduction disappears (engine has no full reduction table yet). */
export const LIANTIS_UNEMPLOYMENT_REDUCTION_ENDS = 2030;
/** EI where software copyrights re-enter author-rights regime (Liantis). */
export const LIANTIS_SOFTWARE_COPYRIGHT_FROM = 2026;

/**
 * @param {number} taxYear
 * @returns {{ kind: "published", base: number } | { kind: "intermediate", provisionalBase: number, lowerYear: number } | { kind: "pre_reform" } | { kind: "post_2031_unknown" }}
 */
export function resolveLiantisQeBase(taxYear) {
  if (taxYear < 2026) return { kind: "pre_reform" };
  if (LIANTIS_QE_BASE_BY_TAX_YEAR[taxYear] != null) {
    return { kind: "published", base: LIANTIS_QE_BASE_BY_TAX_YEAR[taxYear] };
  }
  if (LIANTIS_QE_INTERMEDIATE_YEARS.includes(taxYear)) {
    return { kind: "intermediate", provisionalBase: LIANTIS_QE_BASE_BY_TAX_YEAR[2027], lowerYear: 2027 };
  }
  if (taxYear > 2031) return { kind: "post_2031_unknown" };
  // 2031 is published; gap years already handled
  return { kind: "post_2031_unknown" };
}

/**
 * Entrepreneurial deduction params for a tax year (exact years only; 2029 falls back to 2028 with honesty gate in engine).
 * @param {number} taxYear
 * @returns {{ rate: number, maxBase: number, exactYear: number, exact: boolean } | null}
 */
export function resolveEntrepreneurialDeduction(taxYear) {
  if (taxYear < 2028) return null;
  if (LIANTIS_ENTREPRENEURIAL_DEDUCTION[taxYear]) {
    const p = LIANTIS_ENTREPRENEURIAL_DEDUCTION[taxYear];
    return { ...p, exactYear: taxYear, exact: true };
  }
  if (taxYear === 2029) {
    const p = LIANTIS_ENTREPRENEURIAL_DEDUCTION[2028];
    return { ...p, exactYear: 2028, exact: false };
  }
  if (taxYear > 2030) {
    const p = LIANTIS_ENTREPRENEURIAL_DEDUCTION[2030];
    return { ...p, exactYear: 2030, exact: false };
  }
  // 2030 exact already returned; between 2028 and 2030 only 2029 is non-exact
  const p = LIANTIS_ENTREPRENEURIAL_DEDUCTION[2030];
  return { ...p, exactYear: 2030, exact: true };
}

/** KB entries: published reform facts only (no invented intermediate QE / child majorations / ISOC). */
export const IPP_REFORM_RULES = [
  // taxYear: null on purpose — year selection is in ippReformGates (avoids shifting ruleEngine.latestTaxYear).
  defineRule({
    id: "IPP_REFORM_QE_BASE_2026",
    domain: "IPP",
    category: "quotites",
    taxYear: null,
    rule: "Réforme IPP : quotité exemptée de base portée à 10 910 € (exercice d'imposition 2026).",
    calculation: { formula: "QE_base = 10910", params: { base: 10910, taxYear: 2026, source: "LIANTIS", law: "15/07/2026" } },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_QE_BASE_2027",
    domain: "IPP",
    category: "quotites",
    taxYear: null,
    rule: "Réforme IPP : quotité exemptée de base portée à 11 550 € (exercice d'imposition 2027).",
    calculation: { formula: "QE_base = 11550", params: { base: 11550, taxYear: 2027, source: "LIANTIS", law: "15/07/2026" } },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_QE_BASE_2031",
    domain: "IPP",
    category: "quotites",
    taxYear: null,
    rule: "Réforme IPP : quotité exemptée de base portée à 15 600 € (exercice d'imposition 2031).",
    calculation: { formula: "QE_base = 15600", params: { base: 15600, taxYear: 2031, source: "LIANTIS", law: "15/07/2026" } },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_QE_STEPS_UNPUBLISHED",
    domain: "IPP",
    category: "quotites",
    taxYear: null,
    rule: "Réforme IPP : la quotité exemptée augmente en cinq étapes jusqu'à 15 600 € ; les montants intermédiaires 2028–2030 ne sont pas publiés sur la synthèse Liantis utilisée ici.",
    calculation: {
      formula: "pas de montant inventé",
      params: { intermediateYears: [...LIANTIS_QE_INTERMEDIATE_YEARS], publishedYears: [2026, 2027, 2031] },
    },
    confidence: "LOW",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_CHILD_MAJORATIONS",
    domain: "IPP",
    category: "quotites",
    taxYear: null,
    rule: "Réforme IPP : majorations pour un et deux enfants augmentent progressivement ; à partir de trois enfants, gel au niveau EI 2026. Montants non publiés sur Liantis → pas appliqués numériquement.",
    calculation: { formula: "non paramétré", params: { oneAndTwo: "progressive_unpublished", fromThree: "frozen_at_ei_2026_amount_unpublished" } },
    confidence: "LOW",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_QUOTIENT_CONJUGAL",
    domain: "IPP",
    category: "famille",
    taxYear: null,
    rule: "Réforme IPP : réduction progressive du quotient conjugal dès EI 2027 ; réduit de moitié en EI 2030. Calendrier chiffré non publié sur Liantis → pas de nouveau taux inventé.",
    calculation: {
      formula: "gate only",
      params: { reformFrom: LIANTIS_QUOTIENT_CONJUGAL_REFORM_FROM, halfBy: LIANTIS_QUOTIENT_CONJUGAL_HALF_BY },
    },
    confidence: "LOW",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_PARENT_ISOLE",
    domain: "IPP",
    category: "quotites",
    taxYear: null,
    rule: "Réforme IPP (EI 2030+) : majoration parent isolé réservée à qui vit réellement seul avec les enfants (plus aux cohabitants de fait).",
    calculation: { formula: "singleParent si livesAloneWithChildren", params: { strictFrom: LIANTIS_SINGLE_PARENT_STRICT_FROM } },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_DEDUCTION_ENTREPRENEURIALE",
    domain: "IPP",
    category: "frais_professionnels",
    taxYear: null,
    rule: "Réforme IPP : déduction entrepreneuriale de 10 % des bénéfices/profits, plafond de base 311 € (EI 2028) ; plafond 415 € à partir de EI 2030. Pas pour dirigeants de société (hors périmètre Liantis détaillé).",
    taxpayerTypes: ["independant", "profession_liberale"],
    calculation: {
      formula: "min(bénéfice × 10 %, plafond)",
      params: {
        byTaxYear: { ...LIANTIS_ENTREPRENEURIAL_DEDUCTION },
        rate: LIANTIS_ENTREPRENEURIAL_DEDUCTION[2028].rate,
        maxBase2028: LIANTIS_ENTREPRENEURIAL_DEDUCTION[2028].maxBase,
        maxBase2030: LIANTIS_ENTREPRENEURIAL_DEDUCTION[2030].maxBase,
      },
    },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_CHOMAGE_REDUCTION",
    domain: "IPP",
    category: "reductions",
    taxYear: null,
    rule: "Réforme IPP : réduction d'impôt pour allocations de chômage réduite progressivement dès EI 2027 et supprimée en EI 2030. Barème de réduction non publié sur Liantis → non calculé.",
    calculation: {
      formula: "non calculé",
      params: { progressiveFrom: 2027, ends: LIANTIS_UNEMPLOYMENT_REDUCTION_ENDS },
    },
    confidence: "LOW",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
  defineRule({
    id: "IPP_REFORM_DROITS_AUTEUR_LOGICIEL",
    domain: "IPP",
    category: "mobilier",
    taxYear: null,
    rule: "Depuis le 1er janvier 2026, les programmes informatiques relèvent à nouveau du régime des droits d'auteur ; forfait de frais limité aux artistes avec attestation de travail des arts.",
    calculation: { formula: "voir IPP_DROITS_AUTEUR + gates", params: { softwareFrom: LIANTIS_SOFTWARE_COPYRIGHT_FROM } },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [LIANTIS()],
    tests: T,
  }),
];