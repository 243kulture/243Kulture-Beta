import { describe, it, expect } from "vitest";
import { checkDocument, checkExpenseFull } from "../jovataxCheck.js";
import { simulate, simulatePurchase } from "../simulationEngine.js";
import { createProfile, setField, missingFor, completeness, getValue, profileFromOnboarding } from "../profile.js";
import { canUse, FEATURES } from "../premium.js";

const existing = [{ id: "D-28", marchand: "TotalEnergies", note: "Carburant", date: "2026-07-04", ttc: 78.4, tva: 13.61 }];

describe("Jovatax Check", () => {
  it("document complet et cohérent : ok", () => {
    const r = checkDocument({ marchand: "Proximus", note: "Abonnement pro", date: "2026-07-08", ttc: 45, tva: 7.81 }).result;
    expect(r).toMatchObject({ accepted: true, blocking: false, status: "ok" });
  });
  it("données manquantes : signalées, jamais bloquantes", () => {
    const r = checkDocument({ marchand: "Inconnu", ttc: 20 });
    expect(r.result.accepted).toBe(true);
    expect(r.result.flags.filter((f) => f.code === "MISSING_FIELD").map((f) => f.field)).toEqual(["date", "tva"]);
    expect(r.confidence.status).toBe("MISSING_INFORMATION");
  });
  it("TVA incohérente", () => {
    expect(checkDocument({ marchand: "X", note: "fournitures", date: "2026-07-01", ttc: 100, tva: 30 }).result.flags.map((f) => f.code)).toContain("VAT_INCOHERENT");
  });
  it("doublon", () => {
    expect(checkDocument({ marchand: "TotalEnergies", note: "Carburant", date: "2026-07-05", ttc: 78.4, tva: 13.61 }, { existing }).result.flags.map((f) => f.code)).toContain("DUPLICATE");
  });
  it("catégorie inhabituelle pour ce fournisseur", () => {
    expect(checkDocument({ marchand: "TotalEnergies", note: "Repas client", date: "2026-08-01", ttc: 30, tva: 5.21 }, { existing }).result.flags.map((f) => f.code)).toContain("UNUSUAL_CATEGORY");
  });
  it("dépense privée et absence de facture", () => {
    const codes = checkDocument({ marchand: "Club Med", note: "vacances", date: "2026-08-01", ttc: 1210, tva: 210, hasInvoice: false }).result.flags.map((f) => f.code);
    expect(codes).toEqual(expect.arrayContaining(["PRIVATE_USE", "NO_INVOICE"]));
  });

  it("checkExpenseFull : impact fiscal et explications", () => {
    const r = checkExpenseFull(
      { marchand: "Proximus", note: "Abonnement pro", date: "2026-07-08", ttc: 45, tva: 7.81 },
      { marginalRate: 0.4 }
    ).result;
    expect(r.fiscalImpact).toBeTruthy();
    expect(r.explanations.length).toBeGreaterThan(1);
    expect(r.overallStatus).toBeTruthy();
  });
});

describe("SimulationEngine", () => {
  const base = { revenue: 60000, expenses: 15000 };
  it("forme complète du résultat", () => {
    const s = simulatePurchase(base, { description: "ordinateur", amount: 1500 });
    expect(Object.keys(s)).toEqual(expect.arrayContaining(["scenarioA", "scenarioB", "differences", "taxImpact", "vatImpact", "accountingImpact", "cashImpact", "warnings", "assumptions", "confidence"]));
    expect(s.accountingImpact).toBe(-413.22);
    expect(s.taxImpact).toBeLessThan(0);
    expect(s.cashImpact).toBeCloseTo(-1500 + 260.33 - s.taxImpact, 1);
  });
  it("épargne-pension : réduction d'impôt, sortie de trésorerie", () => {
    const s = simulate({ ...base, label: "Sans" }, { ...base, label: "Avec", reductions: { pensionSavings: 1020 } });
    expect(s.taxImpact).toBeCloseTo(-306 * 1.07, 1);
    expect(s.cashImpact).toBeCloseTo(-1020 + 306 * 1.07, 1);
  });
  it("chiffre d'affaires supplémentaire : TVA et impôt en hausse", () => {
    const s = simulate(base, { ...base, revenue: 70000 });
    expect(s.vatImpact).toBe(2100);
    expect(s.taxImpact).toBeGreaterThan(0);
  });
});

describe("Profil fiscal progressif", () => {
  it("chaque champ garde valeur, date, source, confiance, mise à jour", () => {
    const p = setField({}, "household.children", 2, { source: "chat", date: "2026-01-01", now: "2026-09-30T10:00:00Z" });
    expect(p["household.children"]).toEqual({ value: 2, date: "2026-01-01", source: "chat", confidence: "CONFIRMED", updatedAt: "2026-09-30T10:00:00Z" });
  });
  it("valeur déduite : estimation", () => expect(setField({}, "x", 1, { source: "deduced" }).x.confidence).toBe("ESTIMATE"));
  it("questions ouvertes selon la situation", () => {
    const single = missingFor(createProfile({ "household.status": "isole" }), "ipp").map((m) => m.field);
    expect(single).not.toContain("household.spouseIncome");
    const married = missingFor(createProfile({ "household.status": "marie" }), "ipp").map((m) => m.field);
    expect(married).toContain("household.spouseIncome");
  });
  it("complétude", () => {
    expect(completeness({}, "vat")).toBe(0);
    expect(completeness(createProfile({ "vat.regime": "normal", "vat.annualTurnover": 1, "income.expectedAnnualRevenue": 1 }), "vat")).toBe(1);
  });
  it("onboarding de l'app", () => {
    expect(getValue(profileFromOnboarding({ profil: "particulier", sousProfil: "particulier" }), "activity.taxpayerType")).toBe("particulier");
    expect(getValue(profileFromOnboarding({ profil: "independant" }), "activity.taxpayerType")).toBe("independant");
    expect(profileFromOnboarding({ profil: "independant" })["activity.taxpayerType"].source).toBe("onboarding");
  });
});

describe("Premium", () => {
  it("simulations et conseil complet réservés à Premium", () => {
    expect(canUse("essentiel", "simulations")).toBe(false);
    expect(canUse("premium", "simulations")).toBe(true);
    expect(canUse("essentiel", "jovatax_check")).toBe(true);
  });
  it("chaque fonctionnalité pointe vers un moteur", () => Object.values(FEATURES).forEach((f) => expect(f.engine).toBeTruthy()));
});
