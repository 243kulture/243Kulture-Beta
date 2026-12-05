// @ts-check
/**
 * SPF Finances + mypension — guidance pensionnés (Cadre V).
 * Engine corpus only. No invented réduction d'impôt / barème.
 * Assess helpers avoid createRun to prevent kb ↔ ruleEngine cycles.
 */
import { defineRule } from "./rule.js";
import { src } from "./sources.js";
import { ConfidenceTracker } from "../core/confidence.js";

const T = ["official-corpus-guidance.test.js"];
const SPF = [
  src("SPF_PENSION_DECLARATION", "Ma pension et ma déclaration"),
  src("SPF_PENSION_IMPOTS", "Ma pension et mes impôts"),
  src("SPF_DECL_PART1_BXL_2026", "Cadre V — codes fiche"),
  src("MYPENSION_BE", "Portail carrière / fiche"),
];

/** Gaps explicites — ne jamais inventer hors corpus. */
export const PENSION_GAPS = Object.freeze({
  reductionBareme: {
    id: "GAP_PENSION_REDUCTION_BAREME",
    label: "Barème chiffré de la réduction d'impôt pour pension (absent pages SPF tip)",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
  conventionPays: {
    id: "GAP_PENSION_FOREIGN_CONVENTION",
    label: "Mapping convention pays → imposition (hors app SPF DE/ES/FR/GR/IT/LU/NL)",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
  mypensionLive: {
    id: "GAP_MYPENSION_LIVE",
    label: "Données carrière / montant pension live mypension",
    statusWhenMissing: "MISSING_INFORMATION",
  },
  inr: {
    id: "GAP_PENSION_INR",
    label: "Régime INR (non-résidents) — hors corpus résident tip",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
});

export const PENSION_GUIDANCE_SOURCE = Object.freeze({
  clientFacing: false,
  printable: false,
  exposure: "engine_only",
  corpusDir: "media/jovatax-pension-foreign-sources",
  gaps: PENSION_GAPS,
});

/** Codes fiche Cadre V (revenus 2025 / EI 2026) — transcription SPF, pas calcul. */
export const CADRE_V_FICHE_CODES = Object.freeze({
  legalOrdinary: "228",
  arrearsLegal: "230",
  withholdingBoxB: "225",
});

export const PENSION_GUIDANCE_RULES = [
  defineRule({
    id: "IPP_PENSION_CADRE_V_STRUCTURE",
    domain: "IPP",
    category: "pension",
    taxYear: null,
    rule: "Les pensions se déclarent au Cadre V : rubrique A pour toutes les pensions (belges et étrangères), rubrique B pour le précompte professionnel belge (jamais l'impôt étranger), rubrique C uniquement pour les pensions étrangères exonérables ou à imposition distincte 0 %.",
    confidence: "HIGH",
    sourceInternal: SPF,
    tests: T,
    taxpayerTypes: ["remplacement", "particulier", "salarie", "independant", "dirigeant"],
  }),
  defineRule({
    id: "IPP_PENSION_BE_PREREMFILL",
    domain: "IPP",
    category: "pension",
    taxYear: null,
    rule: "Une pension belge est en principe pré-remplie ; une pension étrangère ne l'est pas — le contribuable complète Cadre V A (et C si exonérable) et conserve les justificatifs.",
    confidence: "HIGH",
    sourceInternal: [src("SPF_PENSION_DECLARATION", "Pension belge / Pension étrangère")],
    tests: T,
    taxpayerTypes: ["remplacement", "particulier", "salarie", "independant", "dirigeant"],
  }),
  defineRule({
    id: "IPP_PENSION_REDUCTION_AUTO",
    domain: "IPP",
    category: "pension",
    taxYear: null,
    rule: "La réduction d'impôt pour pension est calculée automatiquement par le SPF selon la situation et les revenus ; Jovatax ne publie pas de barème chiffré tant qu'il n'est pas dans le corpus officiel tip.",
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [src("SPF_PENSION_IMPOTS", "Réduction d'impôt pour pension")],
    tests: T,
    taxpayerTypes: ["remplacement", "particulier", "salarie", "independant", "dirigeant"],
  }),
  defineRule({
    id: "IPP_PENSION_MYPENSION_POINTER",
    domain: "IPP",
    category: "pension",
    taxYear: null,
    rule: "Pour le montant de pension, les fiches et la carrière, s'adresser au Service fédéral des Pensions (mypension) ; le SPF Finances traite la déclaration et le calcul d'impôt.",
    confidence: "HIGH",
    sourceInternal: [src("MYPENSION_BE", "Portail"), src("SPF_PENSION_DECLARATION", "Qui contacter")],
    tests: T,
    taxpayerTypes: ["remplacement", "particulier", "salarie", "independant", "dirigeant"],
  }),
  defineRule({
    id: "IPP_PENSION_FOREIGN_CONVENTION_GATE",
    domain: "IPP",
    category: "pension",
    taxYear: null,
    rule: "Le pays d'imposition d'une pension étrangère dépend de la convention fiscale ; hors mapping tip publié, le traitement chiffré exige une vérification professionnelle.",
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [src("SPF_PENSION_DECLARATION", "Convention fiscale")],
    tests: T,
    taxpayerTypes: ["remplacement", "particulier", "salarie", "independant", "dirigeant"],
  }),
];

/**
 * Honesty gate — guidance only ; no tax formula / réduction inventée.
 * @param {object} [input]
 * @param {boolean|number|null} [input.amounts]
 * @param {string|null} [input.foreignCountry]
 * @param {boolean} [input.foreignExemptClaim]
 * @param {boolean} [input.resident]
 */
export function assessPensionGuidance(input = {}) {
  const tracker = new ConfidenceTracker();
  const checks = [];
  const gaps = [];
  /** @type {"MISSING_INFORMATION"|"ESTIMATE"|"ACCOUNTANT_REQUIRED"} */
  let status = "ESTIMATE";
  const rulesUsed = [
    "IPP_PENSION_CADRE_V_STRUCTURE",
    "IPP_PENSION_BE_PREREMFILL",
    "IPP_PENSION_REDUCTION_AUTO",
    "IPP_PENSION_MYPENSION_POINTER",
  ];

  if (input.resident === false) {
    gaps.push(PENSION_GAPS.inr);
    checks.push({ id: PENSION_GAPS.inr.id, status: "ACCOUNTANT_REQUIRED", label: PENSION_GAPS.inr.label });
    tracker.raise("ACCOUNTANT_REQUIRED", "Profil INR / non-résident hors corpus pension résident tip.");
    status = "ACCOUNTANT_REQUIRED";
  }

  const hasAmounts =
    input.amounts === true ||
    (typeof input.amounts === "number" && Number.isFinite(input.amounts) && input.amounts > 0);
  if (!hasAmounts) {
    gaps.push(PENSION_GAPS.mypensionLive);
    checks.push({
      id: PENSION_GAPS.mypensionLive.id,
      status: "MISSING_INFORMATION",
      label: "Montants / fiche pension absents",
    });
    tracker.raise("MISSING_INFORMATION", "Sans montants ou fiche pension, pas d'estimation fiscale pension.");
    status = "MISSING_INFORMATION";
  }

  if (input.foreignCountry) {
    rulesUsed.push("IPP_PENSION_FOREIGN_CONVENTION_GATE");
    const mapped = ["DE", "ES", "FR", "GR", "IT", "LU", "NL"].includes(String(input.foreignCountry).toUpperCase());
    if (!mapped) {
      gaps.push(PENSION_GAPS.conventionPays);
      checks.push({
        id: PENSION_GAPS.conventionPays.id,
        status: "ACCOUNTANT_REQUIRED",
        label: PENSION_GAPS.conventionPays.label,
      });
      tracker.raise("ACCOUNTANT_REQUIRED", "Convention pension pays non mappée dans le corpus tip.");
      status = "ACCOUNTANT_REQUIRED";
    } else if (input.foreignExemptClaim) {
      checks.push({
        id: "PENSION_FOREIGN_EXEMPT_CLAIM",
        status: "ACCOUNTANT_REQUIRED",
        label: "Exonération Cadre V C — à confirmer via convention / app SPF",
      });
      tracker.raise("ACCOUNTANT_REQUIRED", "Claim exonération pension étrangère : vérification convention requise.");
      status = "ACCOUNTANT_REQUIRED";
    } else {
      checks.push({
        id: "PENSION_FOREIGN_DECLARE_A",
        status: "ESTIMATE",
        label: "Pension étrangère à reprendre en Cadre V A (guidance)",
      });
    }
  }

  gaps.push(PENSION_GAPS.reductionBareme);
  checks.push({
    id: PENSION_GAPS.reductionBareme.id,
    status: "ACCOUNTANT_REQUIRED",
    label: PENSION_GAPS.reductionBareme.label,
  });
  if (hasAmounts && status === "ESTIMATE") {
    tracker.raise("ACCOUNTANT_REQUIRED", "Réduction d'impôt pension : barème chiffré absent du corpus SPF tip.");
    status = "ACCOUNTANT_REQUIRED";
  }

  const confidence = tracker.toJSON();
  return {
    result: {
      clientFacing: false,
      exposure: "engine_only",
      status,
      checks,
      gaps: gaps.map((g) => g.id),
      cadreV: {
        boxA: "toutes pensions",
        boxB: "précompte belge uniquement (code 225)",
        boxC: "pensions étrangères exonérables / 0 % seulement",
        ficheCodes: CADRE_V_FICHE_CODES,
      },
      inventedReduction: false,
    },
    confidence,
    applicableRules: rulesUsed.map((id) => ({ id })),
    accountantRequired: status === "ACCOUNTANT_REQUIRED",
  };
}
