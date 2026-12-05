import { describe, it, expect } from "vitest";
import { advise, compareFlatVsReal, categorySpikes } from "../advisorEngine.js";
import { computeDashboard } from "../taxEngine.js";
import { createProfile } from "../profile.js";

describe("ADV_FRAIS_REELS_VS_FORFAIT", () => {
  it("trajet important : frais réels plus avantageux", () => {
    const r = compareFlatVsReal({ taxpayerType: "salarie", professionalIncome: 42000, realExpenses: 6300, communalRate: 0 }).result;
    expect(r.best).toBe("reels");
    expect(r.saving).toBeCloseTo((6300 - 5750) * 0.45, 2);
  });
  it("petits frais : forfait", () => {
    expect(compareFlatVsReal({ taxpayerType: "salarie", professionalIncome: 42000, realExpenses: 500, communalRate: 0 }).result.best).toBe("forfait");
  });
});

describe("ADV_HAUSSE_CATEGORIE", () => {
  it("catégorie en forte hausse signalée", () => {
    const r = categorySpikes([{ note: "Carburant", ttc: 300 }], [{ note: "Carburant", ttc: 100 }]).result;
    expect(r[0]).toMatchObject({ category: "carburant", change: 2 });
  });
  it("petite variation ignorée", () => {
    expect(categorySpikes([{ note: "Carburant", ttc: 110 }], [{ note: "Carburant", ttc: 100 }]).result).toHaveLength(0);
  });
});

describe("ADV_PROPOSITION_SIMPLIFIEE / ADV_DECLARER_MOBILIER_REMBOURSEMENT / ADV_BAIL_MEUBLE_VENTILATION", () => {
  it("salarié : checklist de la proposition simplifiée", () => {
    const r = advise({ profile: createProfile({ "activity.taxpayerType": "salarie" }), plan: "premium" }).result;
    expect(r.items.map((i) => i.id)).toContain("simplified_proposal");
  });
  it("dividendes et location meublée : conseils", () => {
    const r = advise({ movable: [{ kind: "dividend", amount: 500 }], furnishedRental: true, plan: "premium" }).result;
    expect(r.items.map((i) => i.id)).toEqual(expect.arrayContaining(["declare_dividends", "furnished_lease"]));
  });
});

describe("AdvisorEngine — tableau de bord et offres", () => {
  const factures = [{ id: "F-1", client: "Brasserie", ht: 30000, statut: "en retard" }];
  const profile = createProfile({ "activity.taxpayerType": "independant", "income.expectedAnnualRevenue": 60000, "income.expectedAnnualExpenses": 15000 });
  const dashboard = computeDashboard({ factures, depenses: [], profile, today: "2026-09-30" });
  it("alertes : TVA, facture en retard ; simulation épargne-pension en Premium", () => {
    const r = advise({ dashboard, factures, profile, today: "2026-09-30", plan: "premium" }).result;
    const ids = r.items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(["vat_deadline", "late_F-1", "pension_savings"]));
    expect(r.items.find((i) => i.id === "pension_savings").amount).toBeGreaterThan(300);
  });
  it("Essentiel : 3 éléments, pas de simulation", () => {
    const r = advise({ dashboard, factures, profile, today: "2026-09-30", plan: "essentiel" }).result;
    expect(r.items.length).toBeLessThanOrEqual(3);
    expect(r.items.some((i) => i.type === "simulation")).toBe(false);
    expect(r.hiddenForPlan).toBeGreaterThan(0);
  });
});
