import { describe, expect, it } from "vitest";
import { createProfile, getValue } from "../engine/profile.js";
import { normalizePeppolSeller, sellerPeppolReadiness } from "../peppol/seller.js";
import {
  applyCompanyForm,
  companyFieldsForStructure,
  entityIdentityFromForm,
  readCompanyForm,
  resolveSellerOverlay,
  seedIdentityFromEntity,
  shouldShowCompanySettings,
} from "./companySettings.js";

/** BCE valide R043 (fixtures Peppol). */
const BCE_OK = "BE0563.846.944";

describe("companySettings", () => {
  it("adapte les labels selon PP / société / ASBL", () => {
    expect(companyFieldsForStructure("pp").fields[0].label).toMatch(/Nom/i);
    expect(companyFieldsForStructure("societe").fields[0].label).toMatch(/Dénomination sociale/i);
    expect(companyFieldsForStructure("asbl").title).toMatch(/Association/i);
    expect(companyFieldsForStructure("societe").fields.every((f) => f.required === false)).toBe(true);
  });

  it("préremplit depuis entityIdentity U1 sans écraser le profil", () => {
    const form = readCompanyForm({}, { name: "Ma SRL", bce: BCE_OK });
    expect(form.legalName).toBe("Ma SRL");
    expect(form.enterpriseNumber).toBe(BCE_OK);

    const profil = applyCompanyForm({}, { legalName: "Déjà sauvé", enterpriseNumber: "BE0000" }, { source: "user" });
    const merged = readCompanyForm(profil, { name: "Ma SRL", bce: BCE_OK });
    expect(merged.legalName).toBe("Déjà sauvé");
    expect(merged.enterpriseNumber).toBe("BE0000");
  });

  it("écrit identity.* + activity.legalForm et miroir entityIdentity", () => {
    const next = applyCompanyForm(
      createProfile(),
      {
        legalName: "ASBL Demo",
        enterpriseNumber: BCE_OK,
        vatNumber: "",
        addressStreet: "Rue de la Loi 1",
        addressPostal: "1000",
        addressCity: "Bruxelles",
        contactEmail: "hello@asbl.be",
        contactPhone: "",
      },
      { legalStructure: "asbl", source: "user" }
    );
    expect(getValue(next, "identity.legalName")).toBe("ASBL Demo");
    expect(getValue(next, "identity.enterpriseNumber")).toBe(BCE_OK);
    expect(getValue(next, "identity.vatNumber")).toBe(null);
    expect(getValue(next, "identity.addressStreet")).toBe("Rue de la Loi 1");
    expect(getValue(next, "activity.legalForm")).toBe("asbl");
    expect(entityIdentityFromForm({ legalName: "ASBL Demo", enterpriseNumber: BCE_OK })).toEqual({
      name: "ASBL Demo",
      bce: BCE_OK,
    });
  });

  it("seedIdentityFromEntity ne touche pas un profil déjà rempli", () => {
    const seeded = seedIdentityFromEntity({}, { name: "U1 Name", bce: BCE_OK }, { legalStructure: "societe" });
    expect(getValue(seeded, "identity.legalName")).toBe("U1 Name");
    expect(getValue(seeded, "identity.enterpriseNumber")).toBe(BCE_OK);
    expect(getValue(seeded, "activity.legalForm")).toBe("societe");

    const kept = seedIdentityFromEntity(
      applyCompanyForm({}, { legalName: "Keep", enterpriseNumber: "KEEP" }),
      { name: "U1 Name", bce: BCE_OK }
    );
    expect(getValue(kept, "identity.legalName")).toBe("Keep");
    expect(getValue(kept, "identity.enterpriseNumber")).toBe("KEEP");
  });

  it("resolveSellerOverlay alimente Peppol sans re-demander (profil + entity)", () => {
    const profil = applyCompanyForm(
      {},
      {
        legalName: "Vendeur SRL",
        enterpriseNumber: BCE_OK,
        addressStreet: "Avenue 2",
        addressPostal: "1050",
        addressCity: "Ixelles",
      },
      { legalStructure: "societe" }
    );
    const overlay = resolveSellerOverlay(profil, null, "Prénom");
    const seller = normalizePeppolSeller(overlay, profil);
    expect(seller.name).toBe("Vendeur SRL");
    expect(seller.enterpriseNumber.replace(/\D/g, "")).toBe("0563846944");
    expect(sellerPeppolReadiness(seller).ready).toBe(true);

    const fromEntityOnly = resolveSellerOverlay({}, { name: "U1 Co", bce: BCE_OK }, "Prénom");
    expect(fromEntityOnly.name).toBe("U1 Co");
    expect(fromEntityOnly.enterpriseNumber).toBe(BCE_OK);
    expect(resolveSellerOverlay({}, null, "Prénom").name).toBe("Prénom");
  });

  it("shouldShowCompanySettings pour indep / modules, pas particulier pur", () => {
    expect(shouldShowCompanySettings({ primarySituation: "independant", modules: { selfEmployedTax: true } })).toBe(
      true
    );
    expect(shouldShowCompanySettings({ legalStructure: "pp", modules: {} })).toBe(true);
    expect(shouldShowCompanySettings({ primarySituation: "salarie", modules: { ipp: true } })).toBe(false);
    expect(shouldShowCompanySettings(null)).toBe(false);
  });

  it("champs optionnels : save partiel ne casse pas readiness partielle", () => {
    const next = applyCompanyForm({}, { legalName: "Solo PP" }, { legalStructure: "pp" });
    const seller = normalizePeppolSeller(resolveSellerOverlay(next, null), next);
    expect(seller.name).toBe("Solo PP");
    expect(sellerPeppolReadiness(seller).ready).toBe(false);
    expect(sellerPeppolReadiness(seller).missing.some((m) => m.includes("enterpriseNumber"))).toBe(true);
  });
});
