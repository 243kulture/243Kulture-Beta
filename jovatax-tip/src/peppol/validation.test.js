import { describe, expect, it } from "vitest";
import { buildUblInvoiceXml } from "./ubl.js";
import { isValidBelgianEnterpriseDigits, validateUblStructure } from "./validation.js";

const SELLER_KBO = "BE0563.846.944";
const BUYER_KBO = "BE0437.295.202";

describe("UBL validation", () => {
  it("accepte UBL BIS 3.0 enrichi", () => {
    const xml = buildUblInvoiceXml(
      { id: "F-1", client: "C", numeroEntreprise: BUYER_KBO, ht: 100, tauxTva: 21, objet: "Test" },
      { enterpriseNumber: SELLER_KBO, name: "V", street: "Rue 1", city: "Bruxelles", postalZone: "1000" }
    );
    const v = validateUblStructure(xml);
    expect(v.ok).toBe(true);
  });

  it("rejette XML vide", () => {
    expect(validateUblStructure("").ok).toBe(false);
    expect(validateUblStructure("").level).toBe("structural_bis3_hint");
  });

  it("signale niveau hint (pas certification XSD)", () => {
    const xml = buildUblInvoiceXml(
      { id: "F-2", client: "C", numeroEntreprise: BUYER_KBO, ht: 50, tauxTva: 21, objet: "T" },
      { enterpriseNumber: SELLER_KBO, name: "V", street: "R", city: "B", postalZone: "1000" }
    );
    expect(validateUblStructure(xml).level).toBe("structural_bis3_hint");
  });

  it("détecte checksum BCE invalide (R043)", () => {
    expect(isValidBelgianEnterpriseDigits("0678234901")).toBe(false);
    expect(isValidBelgianEnterpriseDigits("0437295202")).toBe(true);
    const bad = buildUblInvoiceXml(
      { id: "F-3", client: "C", numeroEntreprise: "BE0678.234.901", ht: 10, tauxTva: 21, objet: "T" },
      { enterpriseNumber: SELLER_KBO, name: "V", street: "R", city: "B", postalZone: "1000" }
    );
    const v = validateUblStructure(bad);
    expect(v.ok).toBe(false);
    expect(v.errors.some((e) => e.code === "UBL_KBO_CHECKSUM")).toBe(true);
  });
});
