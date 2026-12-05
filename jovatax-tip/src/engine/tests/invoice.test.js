import { describe, it, expect } from "vitest";
import { checkInvoice } from "../jovataxCheck.js";
import { analyzeInvoice } from "../taxEngine.js";
import { journalEntries } from "../engines/accountingEngine.js";
import { ruleEngine } from "../core/ruleEngine.js";

describe("INV_NUMERO_ENTREPRISE / INV_PEPPOL_B2B", () => {
  it("client pro sans numéro valide : signalé, jamais bloqué", () => {
    const r = checkInvoice({ clientType: "pro", numeroEntreprise: "BE123" }).result;
    expect(r.blocking).toBe(false);
    expect(r.flags[0].code).toBe("CLIENT_VAT_NUMBER");
  });
  it("numéro valide : aucun signalement", () => {
    expect(checkInvoice({ clientType: "pro", numeroEntreprise: "BE0456.789.123" }).result.flags).toHaveLength(0);
  });
  it("Peppol B2B en vigueur à partir de 2026", () => {
    expect(ruleEngine.applicable({ domain: "INVOICE", date: "2025-12-31" }).map((r) => r.id)).not.toContain("INV_PEPPOL_B2B");
    expect(ruleEngine.applicable({ domain: "INVOICE", date: "2026-01-01" }).map((r) => r.id)).toContain("INV_PEPPOL_B2B");
  });
});

describe("INV_MENTIONS_JOURNAL", () => {
  it("champs du journal requis", () => {
    expect(ruleEngine.params("INV_MENTIONS_JOURNAL").required).toEqual(["date", "ht", "reference", "tauxTva", "tva"]);
    expect(journalEntries({ kind: "sale", ht: 100, vat: 21 }).applicableRules.map((r) => r.id)).toContain("INV_MENTIONS_JOURNAL");
  });
});

describe("INV_ECHEANCE_DEFAUT", () => {
  it("30 jours", () => expect(ruleEngine.params("INV_ECHEANCE_DEFAUT").days).toBe(30));
});

describe("INV_INTERETS_RETARD", () => {
  it("sans TVA", () => expect(ruleEngine.get("INV_INTERETS_RETARD").rule.rule).toMatch(/sans TVA/));
});

describe("À mettre de côté pour une facture", () => {
  it("TVA au taux de la facture + impôt au taux marginal", () => {
    const r = analyzeInvoice({ ht: 1000, tauxTva: 6 }, { marginalBurden: 0.4 }).result;
    expect(r.setAsideVat).toBe(60);
    expect(r.setAsideTax).toBe(400);
    expect(r.setAside).toBe(460);
  });
  it("taux marginal inconnu : 45 % par prudence, estimation", () => {
    const r = analyzeInvoice({ ht: 1000 });
    expect(r.result.setAsideTax).toBe(450);
    expect(r.confidence.status).toBe("ESTIMATE");
  });
});
