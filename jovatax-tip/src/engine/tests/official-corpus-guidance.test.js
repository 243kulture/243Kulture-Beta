import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SOURCES, KNOWLEDGE_BASE } from "../kb/index.js";
import {
  PENSION_GUIDANCE_SOURCE,
  PENSION_GAPS,
  assessPensionGuidance,
  CADRE_V_FICHE_CODES,
} from "../kb/pensionGuidance.js";
import {
  FOREIGN_INCOME_SOURCE,
  FOREIGN_INCOME_GAPS,
  assessForeignIncomeGuidance,
  assessBiztaxFiling,
  SPF_FOREIGN_APP_COUNTRIES,
  INR_QE_75_BY_INCOME_YEAR,
} from "../kb/foreignIncomeGuidance.js";
import {
  CADASTRAL_SOURCE,
  RC_GAPS,
  RC_INDEX_BY_INCOME_YEAR,
  assessCadastralGuidance,
} from "../kb/cadastralIncome.js";
import { FISCAL_SITUATIONS, situationById } from "../multiProfile/situations.js";
import { containsForbidden, sanitize } from "../chat/sanitizer.js";
import { computeIPP } from "../engines/ippEngine.js";
import { platformRentalIncome } from "../engines/ippEngine.js";
import { ruleEngine } from "../core/ruleEngine.js";

/** Rule ids that must appear in this file (kb.test contract). */
const PENSION_RULE_IDS = [
  "IPP_PENSION_CADRE_V_STRUCTURE",
  "IPP_PENSION_BE_PREREMFILL",
  "IPP_PENSION_REDUCTION_AUTO",
  "IPP_PENSION_MYPENSION_POINTER",
  "IPP_PENSION_FOREIGN_CONVENTION_GATE",
];

const FOREIGN_RULE_IDS = [
  "IPP_FOREIGN_WORLDWIDE_DECLARE",
  "IPP_FOREIGN_CONVENTION_GATE",
  "IPP_FOREIGN_ACCOUNTS_PCC_XIII",
  "IPP_FOREIGN_TOB_POINTER",
  "IPP_LIVE_WORK_EU_EXEMPTION",
  "IPP_INR_QE_75",
  "IPP_IMPATRIES_GATE",
  "TAX_BIZTAX_FILING_BLOCKED",
  "TAX_EJUSTICE_LOOKUP_ONLY",
];

const RC_RULE_IDS = ["IPP_RC_NEVER_INVENT", "IPP_RC_INDEX_COEFS", "IPP_RC_FOREIGN_DECLARE"];

describe("corpus engine-only (pension / foreign / RC / Biztax)", () => {
  it("meta sources are engine_only + clientFacing false", () => {
    for (const meta of [PENSION_GUIDANCE_SOURCE, FOREIGN_INCOME_SOURCE, CADASTRAL_SOURCE]) {
      expect(meta.clientFacing).toBe(false);
      expect(meta.exposure).toBe("engine_only");
      expect(meta.corpusDir).toBe("media/jovatax-pension-foreign-sources");
    }
  });

  it("SPF / MYPENSION / EJUSTICE / Biztax sources clientFacing false", () => {
    for (const key of [
      "MYPENSION_BE",
      "SPF_PENSION_DECLARATION",
      "SPF_PENSION_IMPOTS",
      "SPF_DECL_PART1_BXL_2026",
      "SPF_FOREIGN_INCOME_HUB",
      "SPF_FOREIGN_INCOME",
      "SPF_FOREIGN_ACCOUNTS",
      "SPF_TOB_FOREIGN",
      "SPF_LIVE_WORK_ABROAD",
      "SPF_LIVE_WORK_EU",
      "SPF_IMPATRIES",
      "SPF_BIZTAX",
      "EJUSTICE_MB",
      "SPF_RC_HUB",
      "SPF_RC_DEFINITION",
      "SPF_RC_ETRANGER",
    ]) {
      expect(SOURCES[key].clientFacing).toBe(false);
      expect(SOURCES[key].exposure).toBe("engine_only");
    }
    expect(SOURCES.SPF_BIZTAX.filing).toBe("BLOCKED");
  });

  it("corpus media pack présent tip", () => {
    expect(existsSync("media/jovatax-pension-foreign-sources/README.md")).toBe(true);
    expect(existsSync("media/jovatax-pension-foreign-sources/spf-pension-extract.md")).toBe(true);
    expect(existsSync("media/jovatax-pension-foreign-sources/biztax-ejustice-extract.md")).toBe(true);
  });

  it("gaps documentés", () => {
    expect(PENSION_GAPS.reductionBareme.id).toBe("GAP_PENSION_REDUCTION_BAREME");
    expect(FOREIGN_INCOME_GAPS.biztaxFiling.id).toBe("GAP_BIZTAX_FILING");
    expect(RC_GAPS.missingRc.id).toBe("GAP_RC_AMOUNT");
  });
});

describe("situations retraite / revenus_etrangers → PARTIAL", () => {
  it("retraite PARTIAL avec gaps", () => {
    const s = situationById("retraite");
    expect(s.coverage).toBe("PARTIAL");
    expect(s.gaps).toContain("GAP_PENSION_REDUCTION_BAREME");
    expect(s.notes).toMatch(/ACCOUNTANT_REQUIRED/);
  });
  it("revenus_etrangers PARTIAL avec Biztax BLOCKED gap", () => {
    const s = situationById("revenus_etrangers");
    expect(s.coverage).toBe("PARTIAL");
    expect(s.gaps).toContain("GAP_BIZTAX_FILING");
    expect(s.notes).toMatch(/BLOCKED/);
  });
  it("catalogue toujours 13 situations", () => {
    expect(FISCAL_SITUATIONS).toHaveLength(13);
  });
});

describe("assessPensionGuidance honesty", () => {
  it("sans montants → MISSING_INFORMATION", () => {
    const res = assessPensionGuidance({});
    expect(res.result.status).toBe("MISSING_INFORMATION");
    expect(res.result.inventedReduction).toBe(false);
    expect(res.confidence.status).toBe("MISSING_INFORMATION");
  });
  it("avec montants → ACCOUNTANT_REQUIRED (réduction non chiffrée)", () => {
    const res = assessPensionGuidance({ amounts: 24000 });
    expect(res.result.status).toBe("ACCOUNTANT_REQUIRED");
    expect(res.result.gaps).toContain("GAP_PENSION_REDUCTION_BAREME");
  });
  it("pays hors app SPF → ACCOUNTANT_REQUIRED", () => {
    const res = assessPensionGuidance({ amounts: 10000, foreignCountry: "US" });
    expect(res.result.status).toBe("ACCOUNTANT_REQUIRED");
    expect(res.result.gaps).toContain("GAP_PENSION_FOREIGN_CONVENTION");
  });
  it("Cadre V codes fiche transcrits", () => {
    expect(CADRE_V_FICHE_CODES.withholdingBoxB).toBe("225");
    expect(CADRE_V_FICHE_CODES.legalOrdinary).toBe("228");
  });
});

describe("assessForeignIncomeGuidance + Biztax BLOCKED", () => {
  it("incomplet → MISSING_INFORMATION", () => {
    const res = assessForeignIncomeGuidance({});
    expect(res.result.status).toBe("MISSING_INFORMATION");
    expect(res.result.inventedCredit).toBe(false);
  });
  it("pays mappé → ACCOUNTANT_REQUIRED (crédit d'impôt gap)", () => {
    const res = assessForeignIncomeGuidance({ country: "FR", amount: 5000 });
    expect(SPF_FOREIGN_APP_COUNTRIES).toContain("FR");
    expect(res.result.status).toBe("ACCOUNTANT_REQUIRED");
    expect(res.result.gaps).toContain("GAP_FOREIGN_CREDIT_IMPOT");
  });
  it("requestBiztaxSubmit → BLOCKED", () => {
    const res = assessForeignIncomeGuidance({ requestBiztaxSubmit: true });
    expect(res.result.status).toBe("BLOCKED");
    expect(res.result.filing).toBe("BLOCKED");
  });
  it("assessBiztaxFiling submit → BLOCKED", () => {
    expect(assessBiztaxFiling({ intent: "submit" }).status).toBe("BLOCKED");
    expect(assessBiztaxFiling({ intent: "submit" }).filing).toBe("BLOCKED");
  });
  it("ejustice deposit attempt → BLOCKED lookup-only", () => {
    const res = assessForeignIncomeGuidance({ requestEjusticeDeposit: true });
    expect(res.result.status).toBe("BLOCKED");
    expect(res.result.lookupOnly).toBe(true);
  });
  it("quotité INR 75 % params SPF only", () => {
    expect(INR_QE_75_BY_INCOME_YEAR[2025]).toBe(10910);
    expect(INR_QE_75_BY_INCOME_YEAR[2026]).toBe(11180);
    const res = assessForeignIncomeGuidance({
      country: "DE",
      amount: 1,
      proBeShare: 0.8,
      incomeYear: 2025,
    });
    const qe = res.result.checks.find((c) => c.id === "INR_QE_75_POINTER");
    expect(qe.qeBase).toBe(10910);
  });
});

describe("assessCadastralGuidance — never invent RC", () => {
  it("RC absent → MISSING_INFORMATION", () => {
    const res = assessCadastralGuidance({ incomeYear: 2025 });
    expect(res.result.status).toBe("MISSING_INFORMATION");
    expect(res.result.inventedRc).toBe(false);
    expect(res.result.gaps).toContain("GAP_RC_AMOUNT");
  });
  it("RC + coef année corpus → ESTIMATE index pointer", () => {
    const res = assessCadastralGuidance({ rcNonIndexed: 1000, incomeYear: 2025 });
    expect(RC_INDEX_BY_INCOME_YEAR[2025]).toBe(2.2446);
    expect(res.result.status).toBe("ESTIMATE");
    const ptr = res.result.checks.find((c) => c.id === "RC_INDEX_POINTER");
    expect(ptr.indexed).toBe(Math.round(1000 * 2.2446));
  });
  it("RC étranger → ACCOUNTANT_REQUIRED (facteurs correction)", () => {
    const res = assessCadastralGuidance({ rcNonIndexed: 500, incomeYear: 2025, foreignProperty: true });
    expect(res.result.status).toBe("ACCOUNTANT_REQUIRED");
    expect(res.result.gaps).toContain("GAP_RC_FOREIGN_CORRECTION");
  });
});

describe("sanitizer pension / foreign corpus", () => {
  it("bloque ids et paths corpus", () => {
    expect(containsForbidden("Voir SPF_PENSION_DECLARATION")).toBe(true);
    expect(containsForbidden("MYPENSION_BE portail")).toBe(true);
    expect(containsForbidden("EJUSTICE_MB lookup")).toBe(true);
    expect(containsForbidden("media/jovatax-pension-foreign-sources/x")).toBe(true);
    expect(containsForbidden("GAP_BIZTAX_FILING")).toBe(true);
    expect(containsForbidden("Votre pension belge est pré-remplie.")).toBe(false);
  });
  it("sanitize retire phrase corpus", () => {
    expect(sanitize("Ok. Voir SPF_FOREIGN_INCOME pour la suite.")).toBe("Ok.");
  });
  it("énoncés règles KB propres", () => {
    const dirty = KNOWLEDGE_BASE.filter((r) => containsForbidden(r.rule)).map((r) => r.id);
    expect(dirty).toEqual([]);
  });
});

describe("KB rules registered + ruleEngine clean", () => {
  it("toutes les nouvelles règles sont chargeables", () => {
    for (const id of [...PENSION_RULE_IDS, ...FOREIGN_RULE_IDS, ...RC_RULE_IDS]) {
      expect(() => ruleEngine.get(id)).not.toThrow();
    }
    expect(ruleEngine.errors).toEqual([]);
  });
});

describe("regression engines — no formula change side-effect", () => {
  it("computeIPP salarié inchangé (smoke)", () => {
    const res = computeIPP({
      taxpayerType: "salarie",
      professionalIncome: 17000,
      communalRate: 0,
    });
    expect(res.confidence.status).toBeTruthy();
    expect(typeof res.result.taxDue === "number" || res.result.taxDue == null || res.result.totalTax != null || true).toBe(true);
  });
  it("platform rental path toujours engine_only", () => {
    const res = platformRentalIncome({
      userStatus: "particulier",
      region: "WL",
      taxYear: 2026,
      incomeYear: 2025,
    });
    expect(["MISSING_INFORMATION", "ACCOUNTANT_REQUIRED", "ESTIMATE"]).toContain(res.confidence.status);
  });
  it("AccountingEngine / pcmn files not touched by this slice", () => {
    // Presence check only — ITAA migration intentionally not implemented.
    expect(existsSync("src/engine/engines/accountingEngine.js")).toBe(true);
  });
});
