import { describe, expect, it } from "vitest";
import {
  LIGHT_CRM_EXCLUDED_MODULES,
  LIGHT_CRM_STAGES,
  lightCrmAvailable,
  lightCrmDepth,
  createLightCrmLead,
  advanceLightCrmStage,
  assertLightCrmModuleAllowed,
} from "./lightCrmPipeline.js";

describe("lightCrmPipeline — Business/Entreprise only", () => {
  it("pipeline stages lead→devis→signed→invoice", () => {
    expect([...LIGHT_CRM_STAGES]).toEqual(["lead", "devis", "signed", "invoice"]);
  });

  it("locked under Pro 69 ; open on Business/Entreprise", () => {
    expect(lightCrmAvailable("pro_69")).toBe(false);
    expect(lightCrmDepth("pro_69")).toBe("locked");
    expect(lightCrmAvailable("pro_plus")).toBe(true);
    expect(lightCrmDepth("business_109")).toBe("business");
    expect(lightCrmDepth("entreprise")).toBe("entreprise");
  });

  it("crée un lead et avance sans skip", () => {
    const lead = createLightCrmLead({ plan: "pro_plus", clientName: "Atelier Nord", id: "L-1" });
    expect(lead.ok).toBe(true);
    expect(lead.record.stage).toBe("lead");

    const skip = advanceLightCrmStage({
      plan: "pro_plus",
      record: lead.record,
      toStage: "signed",
    });
    expect(skip.ok).toBe(false);
    expect(skip.reason).toBe("STAGE_SKIP");

    const toDevis = advanceLightCrmStage({
      plan: "pro_plus",
      record: lead.record,
      toStage: "devis",
      quoteId: "Q-10",
    });
    expect(toDevis.ok).toBe(true);
    expect(toDevis.record.stage).toBe("devis");
    expect(toDevis.record.quoteId).toBe("Q-10");

    const toSigned = advanceLightCrmStage({
      plan: "pro_plus",
      record: toDevis.record,
      toStage: "signed",
    });
    expect(toSigned.ok).toBe(true);

    const toInv = advanceLightCrmStage({
      plan: "pro_plus",
      record: toSigned.record,
      toStage: "invoice",
      invoiceId: "F-10",
    });
    expect(toInv.ok).toBe(true);
    expect(toInv.record.stage).toBe("invoice");
  });

  it("refuse stock / POS / payroll (pas d'Odoo full)", () => {
    expect(LIGHT_CRM_EXCLUDED_MODULES).toEqual(
      expect.arrayContaining(["stock", "pos", "payroll", "paie"])
    );
    expect(assertLightCrmModuleAllowed("stock").ok).toBe(false);
    expect(assertLightCrmModuleAllowed("pos").ok).toBe(false);
    expect(assertLightCrmModuleAllowed("payroll").ok).toBe(false);
    expect(assertLightCrmModuleAllowed("pipeline").ok).toBe(true);
  });

  it("refuse création lead hors Business", () => {
    const r = createLightCrmLead({ plan: "standard_plus", clientName: "X" });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("PLAN_REQUIRED");
  });
});
