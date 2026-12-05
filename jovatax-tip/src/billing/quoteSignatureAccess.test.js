import { describe, expect, it } from "vitest";
import {
  quoteAcceptMode,
  canCreateQuote,
  canUseCanvasSignature,
  canViewQuoteHashTrail,
  canConvertQuoteToInvoice,
  canUseQuoteReminders,
  canUseLightCrm,
  canSignThisQuote,
  canReadAcceptanceTrail,
  canValidateAcceptanceTrail,
  gateQuoteAction,
  roleAllowsQuoteAction,
} from "./quoteSignatureAccess.js";
import { resolveCabinetRoles } from "../comptable/roles.js";
import { catalogCanUse, normalizePlan } from "./planCatalog.js";

const clientRoles = resolveCabinetRoles({ authenticated: true, ownsClientDossier: true });
const accountantRoles = resolveCabinetRoles({
  authenticated: true,
  activeAccountantGrants: 1,
  ownsClientDossier: false,
});
const adminRoles = resolveCabinetRoles({
  authenticated: true,
  betaRole: "admin",
  ownsClientDossier: true,
});

describe("quoteSignatureAccess — plan ladder", () => {
  it("Free/Starter = simple accept ; Plus = canvas", () => {
    expect(quoteAcceptMode("essentiel")).toBe("simple");
    expect(quoteAcceptMode("free")).toBe("simple");
    expect(quoteAcceptMode("standard")).toBe("simple");
    expect(quoteAcceptMode("starter_8")).toBe("simple");
    expect(quoteAcceptMode("standard_plus")).toBe("canvas");
    expect(quoteAcceptMode("plus_29")).toBe("canvas");
    expect(canCreateQuote("essentiel")).toBe(true);
    expect(canUseCanvasSignature("standard")).toBe(false);
    expect(canUseCanvasSignature("standard_plus")).toBe(true);
  });

  it("Pro+ = trail + convert + quote reminders", () => {
    for (const p of ["essentiel", "standard", "standard_plus"]) {
      expect(canViewQuoteHashTrail(p)).toBe(false);
      expect(canConvertQuoteToInvoice(p)).toBe(false);
      expect(canUseQuoteReminders(p)).toBe(false);
    }
    expect(canViewQuoteHashTrail("pro_69")).toBe(true);
    expect(canConvertQuoteToInvoice("pro_69")).toBe(true);
    expect(canUseQuoteReminders("pro_69")).toBe(true);
    expect(canViewQuoteHashTrail("pro_plus")).toBe(true);
    expect(catalogCanUse("business_109", "quote_hash_trail")).toBe(true);
  });

  it("Business/Entreprise = light CRM only (pas sous Pro 69)", () => {
    expect(canUseLightCrm("pro_69")).toBe(false);
    expect(canUseLightCrm("pro_plus")).toBe(true);
    expect(canUseLightCrm("business")).toBe(true);
    expect(canUseLightCrm("entreprise")).toBe(true);
    expect(normalizePlan("business_109")).toBe("pro_plus");
  });
});

describe("quoteSignatureAccess — roles", () => {
  it("CLIENT signe ses devis ; ACCOUNTANT lit/valide trail ; SUPER_ADMIN tout", () => {
    expect(roleAllowsQuoteAction(clientRoles, "sign")).toBe(true);
    expect(roleAllowsQuoteAction(accountantRoles, "sign")).toBe(false);
    expect(roleAllowsQuoteAction(accountantRoles, "view_trail")).toBe(true);
    expect(canValidateAcceptanceTrail(accountantRoles, "pro_69")).toBe(true);
    expect(canValidateAcceptanceTrail(clientRoles, "pro_69")).toBe(false);
    expect(roleAllowsQuoteAction(adminRoles, "sign")).toBe(true);
    expect(canValidateAcceptanceTrail(adminRoles, "pro_69")).toBe(true);
  });

  it("CLIENT ne signe que son propre devis", () => {
    expect(
      canSignThisQuote({
        roles: clientRoles,
        userId: "u1",
        quote: { ownerUserId: "u1" },
      })
    ).toBe(true);
    expect(
      canSignThisQuote({
        roles: clientRoles,
        userId: "u1",
        quote: { ownerUserId: "u2" },
      })
    ).toBe(false);
    expect(
      canSignThisQuote({
        roles: adminRoles,
        userId: "u1",
        quote: { ownerUserId: "u2" },
      })
    ).toBe(true);
  });

  it("gateQuoteAction combine plan + rôle", () => {
    expect(
      gateQuoteAction({ plan: "essentiel", roles: clientRoles, action: "accept" }).mode
    ).toBe("simple");
    expect(
      gateQuoteAction({ plan: "standard_plus", roles: clientRoles, action: "accept" }).mode
    ).toBe("canvas");
    expect(gateQuoteAction({ plan: "standard_plus", roles: clientRoles, action: "convert" }).ok).toBe(
      false
    );
    expect(gateQuoteAction({ plan: "pro_69", roles: clientRoles, action: "convert" }).ok).toBe(true);
    expect(
      gateQuoteAction({ plan: "pro_69", roles: accountantRoles, action: "validate_trail" }).ok
    ).toBe(true);
    expect(gateQuoteAction({ plan: "pro_69", roles: clientRoles, action: "validate_trail" }).ok).toBe(
      false
    );
    expect(gateQuoteAction({ plan: "pro_plus", roles: clientRoles, action: "light_crm" }).ok).toBe(
      true
    );
    expect(gateQuoteAction({ plan: "pro_69", roles: clientRoles, action: "light_crm" }).ok).toBe(
      false
    );
  });

  it("trail lecture Pro+ + rôle", () => {
    expect(
      canReadAcceptanceTrail({
        plan: "standard_plus",
        roles: clientRoles,
        userId: "u1",
        quote: { ownerUserId: "u1" },
      })
    ).toBe(false);
    expect(
      canReadAcceptanceTrail({
        plan: "pro_69",
        roles: accountantRoles,
        userId: "acc",
        quote: { ownerUserId: "u1" },
      })
    ).toBe(true);
  });
});
