import { describe, it, expect } from "vitest";
import { estimateAnnualTax, computeDashboard, socialContributions, marginalBurden } from "../taxEngine.js";
import { createProfile } from "../profile.js";
import { ruleEngine } from "../core/ruleEngine.js";

describe("TAX_COTISATIONS_SOCIALES_ESTIMATION (conflit)", () => {
  it("20,5 % du revenu net, estimation", () => {
    const r = socialContributions(45000);
    expect(r.result.amount).toBe(9225);
    expect(r.result.quarterly).toBe(2306.25);
    expect(r.confidence.status).toBe("ESTIMATE");
    expect(r.conflicts).toContain("CONFLICT_COTISATIONS_SOCIALES_TAUX");
  });
  it("mode strict : vérification professionnelle", () => expect(socialContributions(45000, { strict: true }).accountantRequired).toBe(true));
});

describe("TAX_PROVISION_PRUDENTE — « 60.000 € gagnés, 15.000 € de dépenses »", () => {
  const r = estimateAnnualTax({ revenue: 60000, expenses: 15000 });
  it("bénéfice, cotisations, impôt, provision", () => {
    expect(r.result.profit).toBe(45000);
    expect(r.result.socialContributions).toBe(9225);
    expect(r.result.ipp.taxableIncome).toBe(35775);
    expect(r.result.ipp.baseTax).toBe(12329.75);
    expect(r.result.incomeTax).toBe(10365.36);
    expect(r.result.provision).toBe(19600);
    expect(r.result.monthly).toBe(1634);
  });
  it("statut indépendant et commune demandés", () => {
    expect(r.missingInformation.map((m) => m.field)).toEqual(expect.arrayContaining(["activity.taxpayerType", "identity.commune"]));
  });
  it("profil complet : taux communal réel utilisé", () => {
    const profile = createProfile({ "activity.taxpayerType": "independant", "identity.communalRate": 0.08 });
    const x = estimateAnnualTax({ revenue: 60000, expenses: 15000, profile });
    expect(x.result.communalRate).toBe(0.08);
    expect(x.missingInformation.map((m) => m.field)).not.toContain("identity.commune");
  });
  it("salarié : pas de cotisations d'indépendant", () => {
    expect(estimateAnnualTax({ revenue: 40000, taxpayerType: "salarie" }).result.socialContributions).toBe(0);
  });
  it("charge marginale incluant cotisations et taxe communale", () => {
    expect(marginalBurden(r)).toBeCloseTo(0.205 + 0.795 * 0.45 * 1.07, 4);
  });
});

describe("TAX_ECHEANCES_TRIMESTRE — tableau de bord", () => {
  const factures = [
    { id: "F-1", ht: 1000, statut: "payée" },
    { id: "F-2", ht: 1000, tauxTva: 6, statut: "en attente" },
  ];
  const depenses = [{ id: "D-1", marchand: "Proximus", note: "Abonnement pro", ttc: 121, tva: 21 }];
  const d = computeDashboard({ factures, depenses, cashStart: 1000, today: "2026-09-30" });
  it("garde la forme des chiffres de l'app", () => {
    expect(Object.keys(d.result)).toEqual(expect.arrayContaining(["solde", "tva", "cotis", "impots", "aToi", "facture", "encaisse", "attente"]));
  });
  it("TVA par facture (plus de 21 % forfaitaire)", () => {
    expect(d.result.tva).toBe(210 + 60 - 21);
    expect(d.result.facture).toBe(1210 + 1060);
    expect(d.result.attente).toBe(1060);
  });
  it("solde et échéance TVA", () => {
    expect(d.result.solde).toBe(1000 + 1210 - 121);
    expect(d.result.analysis.vatDeadline.due).toBe("2026-10-20");
  });
  it("chiffre d'affaires annuel inconnu : extrapolé et demandé", () => {
    expect(d.missingInformation.map((m) => m.field)).toContain("income.expectedAnnualRevenue");
  });
  it("règle d'échéances documentée", () => expect(ruleEngine.get("TAX_ECHEANCES_TRIMESTRE").rule.rule).toMatch(/20 du mois/));
  it("grilles de la déclaration TVA exposées", () => {
    expect(d.result.analysis.vat.grids).toMatchObject({ "01": 1000, "03": 1000, "54": 270, "59": 21, "71": 249 });
  });
  it("assujetti franchisé : pas de TVA à reverser ni de grilles", () => {
    const f = computeDashboard({ factures, depenses, today: "2026-09-30", profile: createProfile({ "vat.regime": "franchise" }) });
    expect(f.result.tva).toBe(0);
    expect(f.result.analysis.vat.grids).toBeNull();
  });
});
