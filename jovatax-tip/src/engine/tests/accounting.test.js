import { describe, it, expect } from "vitest";
import {
  classifyPurchase, computeResult, journalEntries, workerPayslip, legalReserve, simplifiedBookkeeping,
  corporateTax, doubtfulReceivable, deferral,
} from "../engines/accountingEngine.js";

describe("ACC_INVESTISSEMENT_VS_CHARGE / ACC_AMORTISSEMENT_LINEAIRE — ordinateur 1.500 €", () => {
  const r = classifyPurchase({ description: "ordinateur", amount: 1500, marginalRate: 0.45, usagePro: 1, hasInvoice: true });
  it("catégorie, traitement, TVA, amortissement, impact", () => {
    expect(r.result).toMatchObject({ category: "informatique", treatment: "investissement", ht: 1239.67, vat: 260.33, deductibleVat: 260.33 });
    expect(r.result.depreciation.years).toBe(3);
    expect(r.result.depreciation.annual).toBe(413.22);
    expect(r.result.resultImpact).toBe(413.22);
    expect(r.result.taxImpact).toBe(185.95);
  });
  it("le plan d'amortissement totalise la valeur HTVA", () => {
    expect(r.result.depreciation.schedule.reduce((s, x) => s + x.amount, 0)).toBeCloseTo(1239.67, 2);
  });
  it("informations manquantes demandées", () => {
    const m = classifyPurchase({ description: "ordinateur", amount: 1500 });
    expect(m.missingInformation.map((x) => x.field)).toEqual(expect.arrayContaining(["expense.usagePro", "expense.hasInvoice"]));
  });
  it("petite dépense non durable : charge de l'année", () => {
    expect(classifyPurchase({ description: "papier et cartouche", amount: 60.5, usagePro: 1, hasInvoice: true, marginalRate: 0.4 }).result.treatment).toBe("charge");
  });
});

describe("ACC_USAGE_PRIVE_EXCLU / ACC_HORS_TVA", () => {
  it("bateau de plaisance : ni charge ni amortissement", () => {
    expect(classifyPurchase({ description: "bateau de plaisance", amount: 12584 }).result.treatment).toBe("prive");
  });
  it("syllabus ex. 11 : part professionnelle saisie (électricité 40 %)", () => {
    const r = computeResult({ sales: 413580, purchases: 285140, expenses: [{ amount: 2254, usagePro: 0.8 }, { amount: 1258, usagePro: 0.4 }, { amount: 85321 }] }).result;
    expect(r.netResult).toBe(40812.6);
  });
});

describe("ACC_RESULTAT_SIMPLIFIE", () => {
  it("syllabus ex. 9 : RN 16.641", () => {
    expect(computeResult({ sales: 32578, expenses: [{ amount: 15687 }], assets: [{ value: 1250, years: 5 }] }).result.netResult).toBe(16641);
  });
  it("syllabus ex. 10 : RN 44.426", () => {
    const r = computeResult({ sales: 354895, purchases: 145684, expenses: [{ amount: 158695 }], assets: [{ value: 5450, years: 5 }, { value: 125000, years: 25 }] }).result;
    expect(r.grossResult).toBe(209211);
    expect(r.depreciation).toBe(6090);
    expect(r.netResult).toBe(44426);
  });
  it("récapitulatif ex. 1 : PRA recalculé 311.385 (anomalie de la source : 311.485), RN 63.115", () => {
    const r = computeResult({ sales: 458000, purchases: 317750, stockStart: 69500, stockEnd: 75865, expenses: [{ amount: 58500 }], assets: [{ value: 225000, years: 10 }, { value: 12500, years: 5 }] }).result;
    expect(r.costOfPurchases).toBe(311385);
    expect(r.netResult).toBe(63115);
  });
});

describe("ACC_COEFFICIENT_ADMINISTRATIF", () => {
  it("syllabus ex. 13 : CA = 1,6 × PRA, perte 7.880,20", () => {
    const r = computeResult({ adminCoefficient: 1.6, purchases: 275623, expenses: [{ amount: 173254 }] }).result;
    expect(r.turnover).toBe(440996.8);
    expect(r.netResult).toBe(-7880.2);
    expect(r.isLoss).toBe(true);
  });
});

describe("ACC_NOTES_CREDIT_DEBIT", () => {
  it("syllabus ex. 14 : CA 465.889, achats 336.887, RB 129.002", () => {
    const r = computeResult({ sales: 478254, creditNotesIssued: 12365, purchases: 342123, creditNotesReceived: 5236 });
    expect(r.result).toMatchObject({ turnover: 465889, costOfPurchases: 336887, grossResult: 129002 });
    expect(r.confidence.status).toBe("RULE_CONFLICT");
  });
});

describe("ACC_PLAN_COMPTABLE", () => {
  it("achat : 61 / 411 au débit, 440 au crédit, équilibré", () => {
    const lines = journalEntries({ kind: "purchase", ht: 100, vat: 21 }).result;
    expect(lines.map((l) => l.account)).toEqual(["61", "411", "440"]);
    expect(lines.reduce((s, l) => s + l.debit - l.credit, 0)).toBe(0);
  });
  it("vente : 400 / 700 / 451", () => {
    expect(journalEntries({ kind: "sale", ht: 100, vat: 21 }).result.map((l) => l.account)).toEqual(["400", "700", "451"]);
  });
});

describe("ACC_SALAIRE_OUVRIER (conflit taux patronal)", () => {
  it("brut 2.162 : base ONSS 2.334,96, ONSS 305,18, PP 464,21, net 1.392,61, patronal 893,12", () => {
    const r = workerPayslip({ gross: 2162, withholdingRate: 0.25, employerRate: 0.3825 }).result;
    expect(r).toMatchObject({ onssBase: 2334.96, employeeOnss: 305.18, withholding: 464.21, net: 1392.61, employerOnss: 893.12 });
  });
  it("taux patronal absent : info manquante et conflit", () => {
    const r = workerPayslip({ gross: 2162, withholdingRate: 0.25 });
    expect(r.result.employerOnss).toBeNull();
    expect(r.conflicts).toContain("CONFLICT_ONSS_PATRONAL_TAUX");
  });
});

describe("ACC_RESERVE_LEGALE / ACC_TANTIEME_DIVIDENDE / ACC_ISOC_TAUX", () => {
  it("5 % du bénéfice : 65,5", () => expect(legalReserve({ netProfit: 1310, capital: 20000 }).result.allocation).toBe(65.5));
  it("limitée à 10 % du capital", () => expect(legalReserve({ netProfit: 100000, capital: 20000, existingReserve: 1900 }).result.allocation).toBe(100));
  it("ISOC jamais calculé automatiquement", () => {
    const r = corporateTax({ profit: 100000 });
    expect(r.result.computed).toBe(false);
    expect(r.accountantRequired).toBe(true);
    // Delegated to IsocEngine (engines intact) — scope/entity gate, not parallel ACC stub.
    const ids = r.applicableRules.map((x) => x.id);
    expect(ids.some((id) => id.startsWith("ISOC_") || id === "ACC_TANTIEME_DIVIDENDE" || id === "ACC_ISOC_TAUX")).toBe(true);
  });
});

describe("ACC_PETITE_ENTREPRISE / ACC_OBLIGATIONS", () => {
  it("personne physique sous le plafond : comptabilité simplifiée", () => {
    expect(simplifiedBookkeeping({ turnover: 400000, legalForm: "personne_physique" }).result.eligible).toBe(true);
  });
  it("station-service : plafond spécifique", () => {
    expect(simplifiedBookkeeping({ turnover: 600000, legalForm: "snc", sector: "station_service" }).result.eligible).toBe(true);
  });
  it("SRL : comptabilité complète ; conservation 10 ans conseillée", () => {
    const r = simplifiedBookkeeping({ turnover: 100000, legalForm: "srl" });
    expect(r.result.eligible).toBe(false);
    expect(r.result.retentionYearsAdvised).toBe(10);
    expect(r.conflicts).toContain("CONFLICT_CONSERVATION_DUREE");
  });
});

describe("ACC_CREANCE_DOUTEUSE / ACC_REGULARISATIONS", () => {
  it("réduction de valeur sur le HTVA, TVA récupérable en cas de perte", () => {
    expect(doubtfulReceivable({ ttc: 1210, lost: true }).result).toEqual({ account: "407", writeDown: 1000, recoverableVat: 210 });
  });
  it("assurance payée pour 12 mois au 1er juillet : moitié reportée", () => {
    expect(deferral({ amount: 1200, start: "2025-07-01", end: "2026-06-30", closing: "2025-12-31" }).result.deferred).toBeCloseTo(595.07, 2);
  });
});
