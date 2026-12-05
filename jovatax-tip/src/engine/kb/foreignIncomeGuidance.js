// @ts-check
/**
 * SPF — revenus / comptes étrangers + live/work UE + Biztax filing gate.
 * Engine corpus only. No invented crédit d'impôt / taux TOB / conventions.
 */
import { defineRule } from "./rule.js";
import { src } from "./sources.js";
import { ConfidenceTracker } from "../core/confidence.js";

const T = ["official-corpus-guidance.test.js"];

export const FOREIGN_INCOME_GAPS = Object.freeze({
  conventionMap: {
    id: "GAP_FOREIGN_CONVENTION_MAP",
    label: "Mapping exhaustif convention pays → traitement fiscal",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
  creditImpot: {
    id: "GAP_FOREIGN_CREDIT_IMPOT",
    label: "Formules crédit d'impôt / 276… hors corpus tip",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
  tobRates: {
    id: "GAP_TOB_RATES",
    label: "Taux TOB non publiés sur page SPF tip",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
  },
  pccFiling: {
    id: "GAP_PCC_FILING",
    label: "Dépôt PCC / Tax-on-web / DivTax non intégré",
    statusWhenMissing: "BLOCKED",
  },
  biztaxFiling: {
    id: "GAP_BIZTAX_FILING",
    label: "Dépôt Biztax ISoc/IPM/INR-soc non intégré",
    statusWhenMissing: "BLOCKED",
  },
});

export const FOREIGN_INCOME_SOURCE = Object.freeze({
  clientFacing: false,
  printable: false,
  exposure: "engine_only",
  corpusDir: "media/jovatax-pension-foreign-sources",
  gaps: FOREIGN_INCOME_GAPS,
});

export const SPF_FOREIGN_APP_COUNTRIES = Object.freeze(["DE", "ES", "FR", "GR", "IT", "LU", "NL", "UK"]);

export const INR_QE_75_BY_INCOME_YEAR = Object.freeze({
  2025: 10910,
  2026: 11180,
});

export const FOREIGN_INCOME_RULES = [
  defineRule({
    id: "IPP_FOREIGN_WORLDWIDE_DECLARE",
    domain: "IPP",
    category: "foreign",
    taxYear: null,
    rule: "Un résident belge déclare ses revenus mondiaux (y compris immobiliers à l'étranger) ; une convention peut exonérer mais la déclaration reste obligatoire (réserve de progressivité).",
    confidence: "HIGH",
    sourceInternal: [
      src("SPF_FOREIGN_INCOME_HUB", "Hub"),
      src("SPF_FOREIGN_INCOME", "Obligation"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_FOREIGN_CONVENTION_GATE",
    domain: "IPP",
    category: "foreign",
    taxYear: null,
    rule: "Le pays d'imposition et le crédit d'impôt dépendent de la convention ; hors mapping tip publié, le chiffrage exige une vérification professionnelle.",
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [src("SPF_FOREIGN_INCOME", "Imposition")],
    tests: T,
  }),
  defineRule({
    id: "IPP_FOREIGN_ACCOUNTS_PCC_XIII",
    domain: "IPP",
    category: "foreign",
    taxYear: null,
    rule: "Compte à l'étranger : déclaration PCC (BNB) une fois à l'ouverture, et chaque année cadre XIII rubrique A ; assurance-vie étrangère = cadre XIII B sans PCC.",
    confidence: "HIGH",
    sourceInternal: [src("SPF_FOREIGN_ACCOUNTS", "Double obligation")],
    tests: T,
  }),
  defineRule({
    id: "IPP_FOREIGN_TOB_POINTER",
    domain: "IPP",
    category: "foreign",
    taxYear: null,
    rule: "Opérations de bourse via intermédiaire étranger peuvent être soumises à la TOB ; les taux ne sont pas inventés hors page SPF tip.",
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [src("SPF_TOB_FOREIGN", "TOB")],
    tests: T,
  }),
  defineRule({
    id: "IPP_LIVE_WORK_EU_EXEMPTION",
    domain: "IPP",
    category: "foreign",
    taxYear: null,
    rule: "Pour un résident belge actif dans un autre État membre UE, l'exonération avec réserve de progressivité est le schéma typique ; chaque convention reste à lire.",
    confidence: "HIGH",
    sourceInternal: [src("SPF_LIVE_WORK_EU", "Principe")],
    tests: T,
  }),
  defineRule({
    id: "IPP_INR_QE_75",
    domain: "IPP",
    category: "foreign",
    taxYear: null,
    rule: "Quotité exonérée INR si revenus professionnels imposables en Belgique ≥ 75 % du total professionnel : 10.910 € (revenus 2025) et 11.180 € (revenus 2026) — montants SPF page UE ; majorations personnelles non inventées.",
    calculation: {
      formula: "QE_base si pro_BE / pro_mondial >= 0.75",
      params: { qeByIncomeYear: { ...INR_QE_75_BY_INCOME_YEAR }, threshold: 0.75 },
    },
    confidence: "HIGH",
    sourceInternal: [src("SPF_LIVE_WORK_EU", "Quotité exonérée 75 %")],
    tests: T,
  }),
  defineRule({
    id: "IPP_IMPATRIES_GATE",
    domain: "IPP",
    category: "foreign",
    taxYear: null,
    rule: "Le régime impatriés / chercheurs est conditionnel ; les plafonds non détaillés sur la page SPF tip exigent une vérification professionnelle.",
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [src("SPF_IMPATRIES", "Régime")],
    tests: T,
  }),
  defineRule({
    id: "TAX_BIZTAX_FILING_BLOCKED",
    domain: "TAX",
    category: "filing",
    taxYear: null,
    rule: "Biztax est le canal officiel de dépôt ISoc / IPM / INR-soc ; Jovatax ne simule aucun dépôt tant que l'intégration e-service n'est pas réelle.",
    confidence: "HIGH",
    sourceInternal: [src("SPF_BIZTAX", "Filing BLOCKED")],
    tests: T,
  }),
  defineRule({
    id: "TAX_EJUSTICE_LOOKUP_ONLY",
    domain: "TAX",
    category: "filing",
    taxYear: null,
    rule: "ejustice permet la recherche au Moniteur belge, Justel et personnes morales ; ce n'est pas un canal de dépôt fiscal.",
    confidence: "HIGH",
    sourceInternal: [src("EJUSTICE_MB", "Lookup only")],
    tests: T,
  }),
];

/** @param {object} [input] */
export function assessForeignIncomeGuidance(input = {}) {
  const tracker = new ConfidenceTracker();
  const checks = [];
  const gaps = [];
  /** @type {"MISSING_INFORMATION"|"ESTIMATE"|"ACCOUNTANT_REQUIRED"|"BLOCKED"} */
  let status = "ESTIMATE";
  const rulesUsed = ["IPP_FOREIGN_WORLDWIDE_DECLARE", "IPP_FOREIGN_CONVENTION_GATE"];

  if (input.requestBiztaxSubmit) {
    rulesUsed.push("TAX_BIZTAX_FILING_BLOCKED");
    gaps.push(FOREIGN_INCOME_GAPS.biztaxFiling);
    checks.push({
      id: FOREIGN_INCOME_GAPS.biztaxFiling.id,
      status: "BLOCKED",
      label: FOREIGN_INCOME_GAPS.biztaxFiling.label,
    });
    tracker.raise("ACCOUNTANT_REQUIRED", "Dépôt Biztax non intégré — filing BLOCKED.");
    return {
      result: {
        clientFacing: false,
        exposure: "engine_only",
        status: "BLOCKED",
        filing: "BLOCKED",
        checks,
        gaps: gaps.map((g) => g.id),
      },
      confidence: tracker.toJSON(),
      applicableRules: rulesUsed.map((id) => ({ id })),
      accountantRequired: true,
    };
  }

  if (input.requestEjusticeDeposit) {
    rulesUsed.push("TAX_EJUSTICE_LOOKUP_ONLY");
    checks.push({
      id: "EJUSTICE_NOT_FILING",
      status: "BLOCKED",
      label: "ejustice = lookup only ; pas de dépôt",
    });
    tracker.raise("ACCOUNTANT_REQUIRED", "ejustice n'est pas un canal de dépôt.");
    return {
      result: {
        clientFacing: false,
        exposure: "engine_only",
        status: "BLOCKED",
        filing: false,
        lookupOnly: true,
        checks,
        gaps: [],
      },
      confidence: tracker.toJSON(),
      applicableRules: rulesUsed.map((id) => ({ id })),
      accountantRequired: true,
    };
  }

  const hasAmount = typeof input.amount === "number" && Number.isFinite(input.amount);
  const hasCountry = Boolean(input.country);
  if (!hasAmount || !hasCountry) {
    checks.push({
      id: "FOREIGN_INPUT_INCOMPLETE",
      status: "MISSING_INFORMATION",
      label: "Pays et/ou montant revenus étrangers absents",
    });
    tracker.raise("MISSING_INFORMATION", "Profil revenus étrangers incomplet.");
    status = "MISSING_INFORMATION";
  } else {
    const mapped = SPF_FOREIGN_APP_COUNTRIES.includes(String(input.country).toUpperCase());
    if (!mapped) {
      gaps.push(FOREIGN_INCOME_GAPS.conventionMap);
      checks.push({
        id: FOREIGN_INCOME_GAPS.conventionMap.id,
        status: "ACCOUNTANT_REQUIRED",
        label: FOREIGN_INCOME_GAPS.conventionMap.label,
      });
      tracker.raise("ACCOUNTANT_REQUIRED", "Pays hors app SPF tip — convention à faire vérifier.");
      status = "ACCOUNTANT_REQUIRED";
    } else {
      gaps.push(FOREIGN_INCOME_GAPS.creditImpot);
      checks.push({
        id: FOREIGN_INCOME_GAPS.creditImpot.id,
        status: "ACCOUNTANT_REQUIRED",
        label: FOREIGN_INCOME_GAPS.creditImpot.label,
      });
      tracker.raise("ACCOUNTANT_REQUIRED", "Crédit d'impôt / formules 276 non dans corpus tip.");
      status = "ACCOUNTANT_REQUIRED";
    }
  }

  if (input.foreignAccount) {
    rulesUsed.push("IPP_FOREIGN_ACCOUNTS_PCC_XIII");
    if (input.pccDeclared !== true) {
      gaps.push(FOREIGN_INCOME_GAPS.pccFiling);
      checks.push({
        id: FOREIGN_INCOME_GAPS.pccFiling.id,
        status: "BLOCKED",
        label: "PCC non confirmé — dépôt non simulé",
      });
      tracker.raise("ACCOUNTANT_REQUIRED", "Compte étranger sans PCC confirmé ; dépôt PCC BLOCKED tip.");
      if (status !== "MISSING_INFORMATION") status = "ACCOUNTANT_REQUIRED";
    } else {
      checks.push({
        id: "FOREIGN_ACCOUNT_XIII_A",
        status: "ESTIMATE",
        label: "Cadre XIII A chaque année (guidance)",
      });
    }
  }

  if (typeof input.proBeShare === "number") {
    rulesUsed.push("IPP_INR_QE_75");
    const year = input.incomeYear ?? 2025;
    const qe = INR_QE_75_BY_INCOME_YEAR[year];
    if (qe == null) {
      checks.push({
        id: "INR_QE_YEAR_UNKNOWN",
        status: "ACCOUNTANT_REQUIRED",
        label: `Quotité INR 75 % absente du corpus pour revenus ${year}`,
      });
      tracker.raise("ACCOUNTANT_REQUIRED", "Année hors table quotité INR SPF tip.");
      status = "ACCOUNTANT_REQUIRED";
    } else if (input.proBeShare >= 0.75) {
      checks.push({
        id: "INR_QE_75_POINTER",
        status: "ESTIMATE",
        label: `Quotité de base publiée SPF : ${qe} € (revenus ${year}) — majorations non inventées`,
        qeBase: qe,
      });
    }
  }

  return {
    result: {
      clientFacing: false,
      exposure: "engine_only",
      status,
      filing: "BLOCKED",
      checks,
      gaps: gaps.map((g) => g.id),
      inventedCredit: false,
      inventedTobRate: false,
    },
    confidence: tracker.toJSON(),
    applicableRules: rulesUsed.map((id) => ({ id })),
    accountantRequired: status === "ACCOUNTANT_REQUIRED" || status === "BLOCKED",
  };
}

/** @param {{ intent?: "submit"|"lookup" }} [opts] */
export function assessBiztaxFiling(opts = {}) {
  const intent = opts.intent ?? "submit";
  if (intent === "lookup") {
    return {
      clientFacing: false,
      exposure: "engine_only",
      status: "ESTIMATE",
      filing: "BLOCKED",
      message: "Biztax : orientation e-service uniquement ; aucun dépôt tip.",
      source: "SPF_BIZTAX",
    };
  }
  return {
    clientFacing: false,
    exposure: "engine_only",
    status: "BLOCKED",
    filing: "BLOCKED",
    message: "Dépôt Biztax BLOCKED — pas d'intégration e-service tip.",
    source: "SPF_BIZTAX",
  };
}
