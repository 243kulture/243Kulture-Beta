import { describe, it, expect } from "vitest";
import { computeIPP } from "../engines/ippEngine.js";
import { ruleEngine } from "../core/ruleEngine.js";
import {
  LIANTIS_QE_BASE_BY_TAX_YEAR,
  resolveLiantisQeBase,
} from "../kb/ippReform.js";

// Rule ids for KB coverage: IPP_REFORM_QE_BASE_2026, IPP_REFORM_QE_BASE_2027, IPP_REFORM_QE_BASE_2031,
// IPP_REFORM_QE_STEPS_UNPUBLISHED, IPP_REFORM_CHILD_MAJORATIONS, IPP_REFORM_QUOTIENT_CONJUGAL,
// IPP_REFORM_PARENT_ISOLE, IPP_REFORM_DEDUCTION_ENTREPRENEURIALE, IPP_REFORM_CHOMAGE_REDUCTION,
// IPP_REFORM_DROITS_AUTEUR_LOGICIEL.

const ipp = (i) => computeIPP({ communalRate: 0, ...i });

describe("IPP reform — quotité exemptée (Liantis, no invented steps)", () => {
  it("keeps syllabus base for EI 2025", () => {
    const r = ipp({ taxYear: 2025, taxpayerType: "salarie", professionalIncome: 35000, household: { children: 1 } });
    expect(r.result.exemptQuota.base).toBe(ruleEngine.params("IPP_QUOTITE_EXEMPTEE", { taxYear: 2025 }).base);
    expect(r.result.exemptQuota.total).toBe(14410);
  });

  it("applies published QE base 10 910 for EI 2026", () => {
    const r = ipp({ taxYear: 2026, taxpayerType: "salarie", professionalIncome: 35000 });
    expect(r.result.exemptQuota.base).toBe(LIANTIS_QE_BASE_BY_TAX_YEAR[2026]);
    expect(r.confidence.reasons.some((x) => /10910|10 910|Liantis|quotité/i.test(x.reason))).toBe(true);
  });

  it("applies published QE base 11 550 for EI 2027", () => {
    const r = ipp({ taxYear: 2027, taxpayerType: "salarie", professionalIncome: 17000 });
    expect(r.result.exemptQuota.base).toBe(11550);
    expect(resolveLiantisQeBase(2027)).toEqual({ kind: "published", base: 11550 });
  });

  it("EI 2028–2030: ACCOUNTANT_REQUIRED, provisional 2027 base (not invented)", () => {
    const r = ipp({ taxYear: 2029, taxpayerType: "salarie", professionalIncome: 20000 });
    expect(r.result.exemptQuota.base).toBe(11550);
    expect(r.confidence.status).toBe("ACCOUNTANT_REQUIRED");
    expect(r.confidence.reasons.some((x) => /intermédiaire|non chiffr/i.test(x.reason))).toBe(true);
  });

  it("EI 2031: published 15 600", () => {
    const r = ipp({ taxYear: 2031, taxpayerType: "salarie", professionalIncome: 20000 });
    expect(r.result.exemptQuota.base).toBe(15600);
  });

  it("child majorations reform years → ACCOUNTANT_REQUIRED (amounts unpublished)", () => {
    const r = ipp({ taxYear: 2027, taxpayerType: "salarie", professionalIncome: 30000, household: { children: 2 } });
    expect(r.confidence.status).toBe("ACCOUNTANT_REQUIRED");
    expect(r.confidence.reasons.some((x) => /enfants|majorations/i.test(x.reason))).toBe(true);
  });

  it("EI 2030 cohabitant de fait: single-parent needs livesAloneWithChildren", () => {
    const r = ipp({
      taxYear: 2030,
      taxpayerType: "salarie",
      professionalIncome: 30000,
      household: { status: "cohabitant_fait", children: 2 },
    });
    expect(r.result.exemptQuota.singleParent).toBe(0);
    expect(r.missingInformation.some((m) => m.field === "household.livesAloneWithChildren")).toBe(true);
  });

  it("entrepreneurial deduction EI 2028: 10% capped 311", () => {
    const r = ipp({ taxYear: 2028, taxpayerType: "independant", professionalIncome: 40000, realExpenses: 0 });
    expect(r.result.entrepreneurialDeduction).toBe(311);
  });
});