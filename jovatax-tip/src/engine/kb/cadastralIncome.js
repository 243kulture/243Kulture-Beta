// @ts-check
/**
 * SPF — revenu cadastral (définition, coefs, RC étranger).
 * Engine corpus only. Never invent a property RC amount.
 * Does not alter IPP platform rental formulas (already tip).
 */
import { defineRule } from "./rule.js";
import { src } from "./sources.js";
import { ConfidenceTracker } from "../core/confidence.js";

const T = ["official-corpus-guidance.test.js"];

export const RC_INDEX_BY_INCOME_YEAR = Object.freeze({
  2024: 2.1763,
  2025: 2.2446,
  2026: 2.3,
});

export const RC_GAPS = Object.freeze({
  missingRc: {
    id: "GAP_RC_AMOUNT",
    label: "Montant RC bien absent — interdit d'inventer",
    statusWhenMissing: "MISSING_INFORMATION",
  },
  coefYear: {
    id: "GAP_RC_COEF_YEAR",
    label: "Coef d'indexation RC hors table SPF tip",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
  foreignCorrection: {
    id: "GAP_RC_FOREIGN_CORRECTION",
    label: "Facteurs de correction RC étranger (circulaire) non ingérés",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
  regionalPrecompte: {
    id: "GAP_RC_PRECOMPTE_REGIONAL",
    label: "Précompte immobilier régional hors page SPF tip",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
});

export const CADASTRAL_SOURCE = Object.freeze({
  clientFacing: false,
  printable: false,
  exposure: "engine_only",
  corpusDir: "media/jovatax-pension-foreign-sources",
  gaps: RC_GAPS,
});

export const CADASTRAL_RULES = [
  defineRule({
    id: "IPP_RC_NEVER_INVENT",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Le revenu cadastral est fixé par le SPF ; Jovatax n'invente jamais un montant RC pour un bien.",
    confidence: "HIGH",
    sourceInternal: [
      src("SPF_RC_HUB", "Hub"),
      src("SPF_RC_DEFINITION", "Définition"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_RC_INDEX_COEFS",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Coefficients d'indexation RC publiés SPF : 2,1763 (revenus 2024), 2,2446 (2025), 2,3 (2026). Hors table tip → pas d'invention.",
    calculation: {
      formula: "RC_indexé = round(RC_non_indexé × coef_année)",
      params: { indexByIncomeYear: { ...RC_INDEX_BY_INCOME_YEAR } },
    },
    confidence: "HIGH",
    sourceInternal: [src("SPF_RC_DEFINITION", "Coefficients d'indexation")],
    tests: T,
  }),
  defineRule({
    id: "IPP_RC_FOREIGN_DECLARE",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Un bien immobilier à l'étranger doit être déclaré au SPF pour attribution d'un RC ; les facteurs de correction de la circulaire ne sont pas inventés tip.",
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [src("SPF_RC_ETRANGER", "Obligation / Calcul")],
    tests: T,
  }),
];

/** @param {object} [input] */
export function assessCadastralGuidance(input = {}) {
  const tracker = new ConfidenceTracker();
  const checks = [];
  const gaps = [];
  /** @type {"MISSING_INFORMATION"|"ESTIMATE"|"ACCOUNTANT_REQUIRED"} */
  let status = "ESTIMATE";
  const incomeYear = input.incomeYear ?? 2025;
  const coef = RC_INDEX_BY_INCOME_YEAR[incomeYear];
  const rulesUsed = ["IPP_RC_NEVER_INVENT", "IPP_RC_INDEX_COEFS"];

  if (input.rcNonIndexed == null || input.rcNonIndexed === "" || Number(input.rcNonIndexed) <= 0) {
    gaps.push(RC_GAPS.missingRc);
    checks.push({
      id: RC_GAPS.missingRc.id,
      status: "MISSING_INFORMATION",
      label: RC_GAPS.missingRc.label,
    });
    tracker.raise("MISSING_INFORMATION", "RC bien absent — aucun montant inventé.");
    status = "MISSING_INFORMATION";
  } else if (coef == null) {
    gaps.push(RC_GAPS.coefYear);
    checks.push({
      id: RC_GAPS.coefYear.id,
      status: "ACCOUNTANT_REQUIRED",
      label: RC_GAPS.coefYear.label,
    });
    tracker.raise("ACCOUNTANT_REQUIRED", `Coef RC absent pour revenus ${incomeYear}.`);
    status = "ACCOUNTANT_REQUIRED";
  } else {
    const rc = Number(input.rcNonIndexed);
    const indexed = Math.round(rc * coef);
    checks.push({
      id: "RC_INDEX_POINTER",
      status: "ESTIMATE",
      label: `RC indexé indicatif (coef SPF ${coef}) : ${indexed} € — path imposable selon situation`,
      coef,
      indexed,
    });
  }

  if (input.foreignProperty) {
    rulesUsed.push("IPP_RC_FOREIGN_DECLARE");
    gaps.push(RC_GAPS.foreignCorrection);
    checks.push({
      id: RC_GAPS.foreignCorrection.id,
      status: "ACCOUNTANT_REQUIRED",
      label: RC_GAPS.foreignCorrection.label,
    });
    tracker.raise("ACCOUNTANT_REQUIRED", "RC étranger : facteurs de correction hors corpus tip.");
    status = "ACCOUNTANT_REQUIRED";
  }

  gaps.push(RC_GAPS.regionalPrecompte);
  checks.push({
    id: RC_GAPS.regionalPrecompte.id,
    status: "ACCOUNTANT_REQUIRED",
    label: RC_GAPS.regionalPrecompte.label,
  });

  return {
    result: {
      clientFacing: false,
      exposure: "engine_only",
      status,
      checks,
      gaps: gaps.map((g) => g.id),
      inventedRc: false,
      coefTable: RC_INDEX_BY_INCOME_YEAR,
    },
    confidence: tracker.toJSON(),
    applicableRules: rulesUsed.map((id) => ({ id })),
    accountantRequired: status === "ACCOUNTANT_REQUIRED",
  };
}
