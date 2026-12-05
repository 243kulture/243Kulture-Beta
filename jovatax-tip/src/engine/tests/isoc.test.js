import { describe, it, expect } from "vitest";
import { estimateIsoc, corporateTax, normalizeLegalForm, resolveTaxRegime } from "../engines/isocEngine.js";
import { directorMinRemuneration } from "../kb/isoc.js";
import { resolveConversationDepth, buildPersonalizedSituation } from "../personalization/planConversationDepth.js";
import { sanitize, containsForbidden } from "../chat/sanitizer.js";

// Rule ids referenced for KB coverage (ISOC_SCOPE_ENTITY, ISOC_TAUX_ORDINAIRE, ISOC_TAUX_REDUIT_PME,
// ISOC_PME_CONDITIONS, ISOC_CCC, ISOC_RDT, ISOC_RESERVE_LEGALE, ISOC_RESERVES_TYPES,
// ISOC_ATN_EXCESS_PME, ISOC_SCHEMA_DEDUCTIONS).

describe("ISOC routing by entity status", () => {
  it("normalizes SRL / ASBL aliases", () => {
    expect(normalizeLegalForm("SRL")).toBe("srl");
    expect(normalizeLegalForm("VZW")).toBe("asbl");
  });
  it("PP → IPP, ASBL → IPM, SRL → ISOC", () => {
    expect(resolveTaxRegime("personne_physique").regime).toBe("ipp");
    expect(resolveTaxRegime("asbl").regime).toBe("ipm");
    expect(resolveTaxRegime("srl").regime).toBe("isoc");
  });
  it("indépendant: no ISOC computation", () => {
    const r = estimateIsoc({ legalForm: "independant", taxableProfit: 80000 });
    expect(r.result.computed).toBe(false);
    expect(r.result.regime).toBe("ipp");
  });
  it("ASBL: ACCOUNTANT_REQUIRED IPM", () => {
    const r = estimateIsoc({ legalForm: "asbl", taxableProfit: 10000 });
    expect(r.result.regime).toBe("ipm");
    expect(r.accountantRequired).toBe(true);
  });
});

describe("ISOC PME path — reduced rate + CCC (corpus)", () => {
  const basePme = {
    taxYear: 2024,
    legalForm: "srl",
    taxpayerType: "dirigeant",
    taxableProfit: 80000,
    directorRemuneration: 52000,
    dividendsDistributed: 5000,
    paidUpCapital: 100000,
    turnover: 2500000,
    workersFte: 12,
    balanceTotal: 1200000,
  };

  it("PME reduced: 80k × 20% + CCC 3%", () => {
    const r = estimateIsoc(basePme);
    expect(r.result.computed).toBe(true);
    expect(r.result.pme.reducedEligible).toBe(true);
    expect(r.result.tax.brut).toBe(16000);
    expect(r.result.tax.ccc).toBe(480);
    expect(r.result.tax.total).toBe(16480);
    expect(["ESTIMATE", "MISSING_INFORMATION"]).toContain(r.confidence.status);
  });

  it("insufficient director rem → ordinary 25%", () => {
    const r = estimateIsoc({ ...basePme, taxableProfit: 140000, directorRemuneration: 38000 });
    expect(r.result.pme.reducedEligible).toBe(false);
    expect(r.result.tax.brut).toBe(35000);
    expect(r.result.pme.reducedBlockers).toContain("remuneration_insuffisante");
  });

  it("EI 2027 director min rem = 51 000 (Liantis)", () => {
    expect(directorMinRemuneration(2027).amount).toBe(51000);
    const r = estimateIsoc({ ...basePme, taxYear: 2027, directorRemuneration: 50000 });
    expect(r.result.pme.reducedEligible).toBe(false);
    expect(r.result.pme.directorMinRem).toBe(51000);
  });

  it("RDT eligibility without inventing 100%/95% deduction", () => {
    const r = estimateIsoc({
      ...basePme,
      rdtDividends: [
        { amount: 6000, participationShare: 0.25, holdingYears: 2 },
        { amount: 1500, participationShare: 0.02, participationValue: 300000, holdingYears: 2 },
      ],
    });
    expect(r.result.rdt.eligibleBase).toBe(6000);
    expect(r.result.rdt.ineligibleBase).toBe(1500);
    expect(r.result.rdt.deductionApplied).toBe(0);
    expect(r.conflicts).toContain("CONFLICT_ISOC_RDT_TAUX");
    expect(r.accountantRequired).toBe(true);
  });

  it("legal reserve 5% / 10% capital", () => {
    const r = estimateIsoc({
      ...basePme,
      capitalForReserve: 100000,
      legalReserveExisting: 10000,
    });
    expect(r.result.legalReserve.allocation).toBe(0);
  });

  it("corporateTax({profit}) without form stays non-confirmed / accountant", () => {
    const r = corporateTax({ profit: 100000 });
    expect(r.result.computed).toBe(false);
    expect(r.accountantRequired).toBe(true);
  });
});

describe("Plan-gated personalization depth (tip-safe)", () => {
  it("Free is shallow; Business deepest", () => {
    expect(resolveConversationDepth("free").memoryTurns).toBe(1);
    expect(resolveConversationDepth("free").sectorAdaptation).toBe(false);
    expect(resolveConversationDepth("business").memoryTurns).toBeGreaterThan(resolveConversationDepth("plus").memoryTurns);
    expect(resolveConversationDepth("pro").multiEntityCompare).toBe(true);
  });

  it("situation facts capped by plan; honesty flags always on", () => {
    const free = buildPersonalizedSituation({
      legalForm: "srl",
      taxpayerType: "dirigeant",
      sector: "horeca",
      householdStatus: "isole",
      role: "owner",
      taxYear: 2027,
      extra: { a: 1, b: 2, c: 3, d: 4, e: 5 },
    }, "free");
    expect(Object.keys(free.facts).length).toBeLessThanOrEqual(2);
    expect(free.honesty.noFakeExpertise).toBe(true);
    const pro = buildPersonalizedSituation({
      legalForm: "srl",
      taxpayerType: "dirigeant",
      sector: "horeca",
      plan: "pro",
    }, "pro");
    expect(pro.facts.sector).toBe("horeca");
  });
});

describe("Corpus never leaks to client-facing text", () => {
  it("sanitizer strips ISOC syllabus / source paths", () => {
    expect(containsForbidden("Selon le syllabus ISOC-SYLLABUS page 20")).toBe(true);
    expect(containsForbidden("Voir media/jovatax-isoc-sources/foo.pdf")).toBe(true);
    expect(sanitize("Le taux réduit PME est 20 %. Selon le syllabus ISOC. OK pour une SRL.")).not.toMatch(/syllabus/i);
    expect(sanitize("ISOC_TAUX_REDUIT_PME s'applique.")).not.toMatch(/ISOC_TAUX/);
  });
});