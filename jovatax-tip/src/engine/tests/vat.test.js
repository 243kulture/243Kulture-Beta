import { describe, it, expect } from "vitest";
import { computeVatReturn, invoiceVat, expenseVat, splitGross, vatDeadline, clientListing } from "../engines/vatEngine.js";
import { ruleEngine } from "../core/ruleEngine.js";

describe("VAT_TAUX_BELGES", () => {
  it("taux par facture (6 / 12 / 21 %)", () => {
    expect(invoiceVat({ ht: 1000, tauxTva: 6 }).result.vat).toBe(60);
    expect(invoiceVat({ ht: 1000, tauxTva: 12 }).result.vat).toBe(120);
    expect(invoiceVat({ ht: 1000 }).result.vat).toBe(210);
  });
  it("taux inconnu : vérification professionnelle", () => {
    expect(invoiceVat({ ht: 1000, tauxTva: 19 }).confidence.status).toBe("ACCOUNTANT_REQUIRED");
  });
  it("facture seule : calcul confirmé", () => {
    expect(invoiceVat({ ht: 1000, tauxTva: 21 }).confidence.status).toBe("CONFIRMED");
  });
});

describe("VAT_EXTRACTION_TTC", () => {
  it("HT = TTC / 1,21", () => expect(splitGross(121, 21)).toEqual({ ht: 100, tva: 21 }));
  it("dépense sans TVA lue : extraite du TTC", () => expect(expenseVat({ ttc: 106, tauxTva: 6 }).result.vat).toBe(6));
});

describe("VAT_COLLECTEE_VENTES / VAT_SOLDE_DECLARATION", () => {
  it("récapitulatif : 7.455 + ventes comptoir, solde = collectée − récupérable", () => {
    const r = computeVatReturn({
      invoices: [{ ht: 35500 }, { ht: 458000 }],
      expenses: [{ ttc: 317750 + 66622.5, tva: 66622.5 }, { ttc: 58500 + 12285, tva: 12285 }, { ttc: 12500 + 2625, tva: 2625 }],
      annualTurnover: 493500,
    }).result;
    expect(r.collected).toBe(7455 + 96180);
    expect(r.deductible).toBe(81532.5);
    expect(r.balance).toBe(103635 - 81532.5);
  });
  it("solde négatif : TVA à récupérer", () => {
    const r = computeVatReturn({ invoices: [{ ht: 100 }], expenses: [{ ttc: 1210, tva: 210 }], annualTurnover: 1000 }).result;
    expect(r.toRecover).toBe(189);
  });
  it("syllabus ex. 14 : solde (465.889 − 336.887) × 21 % = 27.090,42", () => {
    const r = computeVatReturn({
      invoices: [{ ht: 478254 }, { ht: 12365, type: "credit_note" }],
      expenses: [{ ttc: 342123 * 1.21, tva: 342123 * 0.21 }, { ttc: 5236 * 1.21, tva: 5236 * 0.21, type: "credit_note" }],
      annualTurnover: 465889,
    });
    expect(r.result.balance).toBe(27090.42);
    expect(r.conflicts).toContain("CONFLICT_NOTE_CREDIT_SENS");
  });
});

describe("VAT_DEDUCTION_FACTURE / VAT_DEDUCTION_USAGE_PRO / VAT_LIMITATIONS_SPECIFIQUES", () => {
  it("sans facture : rien à récupérer", () => expect(expenseVat({ ttc: 121, tva: 21, hasInvoice: false }).result.deductible).toBe(0));
  it("usage mixte 40 % : TVA au prorata", () => expect(expenseVat({ ttc: 121, tva: 21, usagePro: 0.4 }).result.deductible).toBe(8.4));
  it("frais de représentation : limitation possible signalée", () => {
    const r = expenseVat({ ttc: 121, tva: 21, categorie: "Frais de représentation" });
    expect(r.warnings.join(" ")).toMatch(/limitation/);
    expect(r.applicableRules.map((x) => x.id)).toContain("VAT_LIMITATIONS_SPECIFIQUES");
  });
  it("repas client : TVA non récupérable (règle d'exclusion)", () => {
    const r = expenseVat({ ttc: 32.5, tva: 2.76, categorie: "Repas client" });
    expect(r.result.deductible).toBe(0);
    expect(r.applicableRules.map((x) => x.id)).toContain("VAT_DEDUCTION_EXCLUSIONS");
  });
  it("TVA lue incohérente : avertissement", () => {
    expect(expenseVat({ ttc: 100, tva: 30 }).warnings.join(" ")).toMatch(/aucun taux/);
  });
});

describe("VAT_PERIODICITE / VAT_PROVISION_PAIEMENT", () => {
  it("échéance T3 : 20 octobre", () => expect(vatDeadline("2026-09-30").result).toMatchObject({ quarter: "T3", due: "2026-10-20" }));
  it("échéance T4 : 20 janvier suivant", () => expect(vatDeadline("2026-11-15").result.due).toBe("2027-01-20"));
  it("au-delà du plafond : mensuelle", () => expect(computeVatReturn({ annualTurnover: 600000 }).result.periodicity).toBe("mensuelle"));
  it("chiffre d'affaires inconnu : information manquante", () => expect(computeVatReturn({}).confidence.status).toBe("MISSING_INFORMATION"));
  it("acomptes déjà versés déduits", () => {
    expect(computeVatReturn({ invoices: [{ ht: 1000 }], annualTurnover: 1000, paidAdvances: 100 }).result.toPay).toBe(110);
  });
});

describe("VAT_INTRACOM_EXPORT / VAT_NOTES_CREDIT / VAT_ESCOMPTE_EMBALLAGES", () => {
  it("export : pas de TVA belge", () => expect(invoiceVat({ ht: 1000, type: "export" }).result.vat).toBe(0));
  it("note de crédit émise : diminue la TVA due, conflit signalé", () => {
    const r = invoiceVat({ ht: 100, type: "credit_note" });
    expect(r.result.vat).toBe(-21);
    expect(r.confidence.status).toBe("RULE_CONFLICT");
  });
  it("escompte / emballages : règle documentée", () => expect(ruleEngine.get("VAT_ESCOMPTE_EMBALLAGES").rule.rule).toMatch(/escompte/));
});

describe("VAT_LISTING_CLIENTS / VAT_REGIME_FORFAITAIRE", () => {
  it("listing annuel groupé par numéro d'entreprise, dû au 31 mars", () => {
    const r = clientListing([
      { client: "A", numeroEntreprise: "BE0456.789.123", ht: 1000 },
      { client: "A", numeroEntreprise: "BE0456.789.123", ht: 500, tauxTva: 6 },
      { client: "Particulier", ht: 300 },
    ], 2026).result;
    expect(r.due).toBe("2027-03-31");
    expect(r.clients).toEqual([{ numeroEntreprise: "BE0456.789.123", client: "A", ht: 1500, tva: 240 }]);
    expect(r.nil).toBe(false);
  });
  it("régime forfaitaire : à vérifier", () => expect(ruleEngine.get("VAT_REGIME_FORFAITAIRE").rule.requiresVerification).toBe(true));
});
