import { describe, it, expect } from "vitest";
import { expenseDeductibility, analyzeExpense } from "../taxEngine.js";
import { detectCategory } from "../engines/accountingEngine.js";
import { ruleEngine } from "../core/ruleEngine.js";

describe("EXP_TAUX_DEDUCTIBILITE", () => {
  it("par défaut 100 %", () => expect(expenseDeductibility({ note: "Abonnement pro", marchand: "Proximus" }).result.rate).toBe(1));
  it("restaurant 69 %", () => expect(expenseDeductibility({ note: "Repas client" }).result.rate).toBe(0.69));
  it("carburant : taux saisi conservé, RULE_CONFLICT", () => {
    const r = expenseDeductibility({ note: "Carburant", deduct: 0.75 });
    expect(r.result.rate).toBe(0.75);
    expect(r.confidence.status).toBe("RULE_CONFLICT");
  });
  it("véhicule sans taux saisi : 50 %", () => expect(expenseDeductibility({ note: "Entretien voiture" }).result.rate).toBe(0.5));
  it("usage mixte : taux effectif", () => expect(expenseDeductibility({ note: "Abonnement internet", usagePro: 0.5 }).result.effectiveRate).toBe(0.5));
});

describe("EXP_CATEGORIES", () => {
  it.each([["Dock USB-C", "informatique"], ["Parking client", "deplacement"], ["Repas client", "restaurant"], ["Carburant", "carburant"], ["xyz", "autre"]])("%s → %s", (t, c) => {
    expect(detectCategory(t).category).toBe(c);
  });
});

describe("EXP_CONDITIONS_DEDUCTIBILITE / EXP_JUSTIFICATIF", () => {
  it("« Est-ce que je peux déduire cette facture ? » — resto 80 €", () => {
    const r = analyzeExpense({ ttc: 80, note: "resto client" }, { marginalRate: 0.45 });
    expect(r.result.verdict).toBe("partiel");
    expect(r.result.deductibleAmount).toBe(45.62);
    expect(r.result.taxSaving).toBe(20.53);
    expect(r.result.conditions).toHaveLength(4);
    expect(r.applicableRules.map((x) => x.id)).toEqual(expect.arrayContaining(["EXP_CONDITIONS_DEDUCTIBILITE", "EXP_JUSTIFICATIF"]));
  });
  it("dépense privée : non", () => expect(analyzeExpense({ ttc: 500, note: "vacances" }).result.verdict).toBe("non"));
  it("écran 229,99 € : investissement amorti", () => {
    const r = analyzeExpense({ ttc: 229.99, tva: 39.93, note: "Écran 27 pouces" }, { marginalRate: 0.4 });
    expect(r.result.treatment).toBe("investissement");
    expect(r.result.vatRecoverable).toBe(39.93);
  });
  it("règles de dépense déclarées", () => {
    expect(ruleEngine.applicable({ domain: "EXPENSE" }).length).toBe(4);
  });
});
