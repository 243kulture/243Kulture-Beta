import { describe, expect, it } from "vitest";
import { buildUblInvoiceXml } from "./ubl.js";
import { preparePeppolOutbound, transmitPeppolInvoice } from "./peppolService.js";
import { runPeppolPipeline } from "./pipeline.js";
import { isPeppolOperational } from "./config.js";
import { normalizePeppolSeller, sellerPeppolReadiness } from "./seller.js";
import { applyCompanyForm, resolveSellerOverlay } from "../ui/companySettings.js";

/** Fixtures Peppol — checksums BCE valides (R043) ; hors SendXML réel. */
const SELLER_KBO = "BE0563.846.944";
const BUYER_KBO = "BE0437.295.202";

describe("Peppol", () => {
  it("n'est pas opérationnel sans variables d'environnement", () => {
    expect(isPeppolOperational()).toBe(false);
  });

  it("génère un UBL minimal avec numéros BE", () => {
    const xml = buildUblInvoiceXml(
      { id: "F-100", client: "Client SPRL", numeroEntreprise: BUYER_KBO, ht: 1000, tauxTva: 21, date: "2026-07-01", objet: "Conseil" },
      { enterpriseNumber: SELLER_KBO, name: "Vendeur" }
    );
    expect(xml).toContain("CustomizationID");
    expect(xml).toContain("F-100");
    expect(xml).toContain("0437295202");
    expect(xml).toContain("BuyerReference");
    expect(xml).toContain("PartyLegalEntity");
    expect(xml).toContain("PaymentMeans");
    expect(xml).toMatch(/<cac:Item>[\s\S]*<cac:ClassifiedTaxCategory>/);
  });

  it("preparePeppolOutbound reste BLOCKED — jamais sent sans réseau", async () => {
    const prep = preparePeppolOutbound({
      invoice: { id: "F-1", client: "A", numeroEntreprise: BUYER_KBO, ht: 500, tva: 21, objet: "S" },
      seller: {
        enterpriseNumber: SELLER_KBO,
        name: "Moi",
        street: "Rue 1",
        city: "Bruxelles",
        postalZone: "1000",
      },
    });
    expect(prep.outcome).toBe("BLOCKED");
    expect(prep.peppolStatus).not.toBe("sent");
    const tx = await transmitPeppolInvoice({
      invoice: { id: "F-1", client: "A", numeroEntreprise: BUYER_KBO, ht: 500, tva: 21, objet: "S" },
      seller: { enterpriseNumber: SELLER_KBO, name: "Moi", street: "R", city: "B", postalZone: "1000" },
    });
    expect(tx.outcome).toBe("BLOCKED");
  });

  it("pipeline expose les étapes UBL / validation / AP / émission", () => {
    const pipe = runPeppolPipeline({
      invoice: { id: "F-2", client: "B", numeroEntreprise: BUYER_KBO, ht: 200, tva: 21, objet: "X" },
      seller: {
        enterpriseNumber: SELLER_KBO,
        name: "Moi",
        street: "Rue 1",
        city: "Bruxelles",
        postalZone: "1000",
      },
    });
    expect(pipe.stages.ubl.status).toBe("ok");
    expect(pipe.stages.emission.status).toBe("blocked");
    expect(pipe.peppolStatus).toBe("emission_blocked");
  });

  it("validation_failed si vendeur incomplet", () => {
    const pipe = runPeppolPipeline({
      invoice: { id: "F-3", client: "B", numeroEntreprise: BUYER_KBO, ht: 10, tva: 21 },
      seller: { enterpriseNumber: SELLER_KBO, name: "Moi" },
    });
    expect(pipe.peppolStatus).toBe("validation_failed");
  });

  it("normalizePeppolSeller lit identity.* du profil (Company Settings)", () => {
    const profil = applyCompanyForm(
      {},
      {
        legalName: "Société Test",
        enterpriseNumber: SELLER_KBO,
        addressStreet: "Rue 1",
        addressPostal: "1000",
        addressCity: "Bruxelles",
      },
      { legalStructure: "societe" }
    );
    const seller = normalizePeppolSeller(resolveSellerOverlay(profil, null, "Prénom"), profil);
    expect(seller.name).toBe("Société Test");
    expect(sellerPeppolReadiness(seller).ready).toBe(true);
  });
});
