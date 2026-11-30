import { describe, expect, it } from "vitest";
import {
  normalizePlan,
  planAtLeast,
  catalogCanUse,
  resolveEffectivePlan,
  aiQuotaLimit,
  PLAN_CATALOG,
  MOLLIE_AMOUNT_TO_PLAN,
  PLAN_ORDER,
} from "./planCatalog.js";

describe("planCatalog", () => {
  it("normalise premium → standard_plus et business → pro_plus", () => {
    expect(normalizePlan("premium")).toBe("standard_plus");
    expect(normalizePlan("PRO_PLUS")).toBe("pro_plus");
    expect(normalizePlan("business_109")).toBe("pro_plus");
    expect(normalizePlan("pro_69")).toBe("pro_69");
    expect(normalizePlan("entreprise_199")).toBe("entreprise");
    expect(normalizePlan("weird")).toBe("essentiel");
  });

  it("définit Free→Entreprise (6 paliers tip)", () => {
    expect(PLAN_ORDER).toEqual([
      "essentiel",
      "standard",
      "standard_plus",
      "pro_69",
      "pro_plus",
      "entreprise",
    ]);
    expect(PLAN_CATALOG.essentiel.prix).toBe(0);
    expect(PLAN_CATALOG.standard.prix).toBe(8.99);
    expect(PLAN_CATALOG.standard_plus.prix).toBe(29);
    expect(PLAN_CATALOG.pro_69.prix).toBe(69);
    expect(PLAN_CATALOG.pro_plus.prix).toBe(119);
    expect(PLAN_CATALOG.entreprise.prix).toBe(199);
  });

  it("quotas IA 10 / 25 / 80 / 120 / null", () => {
    expect(aiQuotaLimit("essentiel")).toBe(10);
    expect(aiQuotaLimit("standard")).toBe(25);
    expect(aiQuotaLimit("standard_plus")).toBe(80);
    expect(aiQuotaLimit("pro_69")).toBe(120);
    expect(aiQuotaLimit("pro_plus")).toBeNull();
    expect(aiQuotaLimit("premium")).toBe(80);
  });

  it("droits features par palier (dont devis / CRM)", () => {
    expect(catalogCanUse("essentiel", "assistant_premium")).toBe(false);
    expect(catalogCanUse("standard", "invoice_understanding")).toBe(true);
    expect(catalogCanUse("standard", "assistant_premium")).toBe(false);
    expect(catalogCanUse("standard_plus", "simulations")).toBe(true);
    expect(catalogCanUse("pro_plus", "delegation")).toBe(true);
    expect(catalogCanUse("standard_plus", "delegation")).toBe(false);
    expect(catalogCanUse("essentiel", "quote_simple_accept")).toBe(true);
    expect(catalogCanUse("standard", "quote_canvas_signature")).toBe(false);
    expect(catalogCanUse("standard_plus", "quote_canvas_signature")).toBe(true);
    expect(catalogCanUse("standard_plus", "quote_convert_invoice")).toBe(false);
    expect(catalogCanUse("pro_69", "quote_convert_invoice")).toBe(true);
    expect(catalogCanUse("pro_69", "light_crm_pipeline")).toBe(false);
    expect(catalogCanUse("pro_plus", "light_crm_pipeline")).toBe(true);
  });

  it("refuse plan payant sans source mollie/admin", () => {
    expect(resolveEffectivePlan({ plan: "pro_plus", plan_source: "demo_toggle" })).toBe("essentiel");
    expect(resolveEffectivePlan({ plan: "standard", plan_source: "mollie" })).toBe("standard");
    expect(resolveEffectivePlan({ plan: "premium", plan_source: "admin" })).toBe("standard_plus");
  });

  it("restreint abonnement past_due / cancelled", () => {
    expect(
      resolveEffectivePlan({ plan: "pro_plus", plan_source: "mollie", subscription_status: "past_due" })
    ).toBe("essentiel");
    expect(
      resolveEffectivePlan({
        plan: "standard_plus",
        plan_source: "mollie",
        subscription_status: "cancelled",
      })
    ).toBe("essentiel");
  });

  it("mappe montants Mollie → plans", () => {
    expect(MOLLIE_AMOUNT_TO_PLAN["8.99"]).toBe("standard");
    expect(MOLLIE_AMOUNT_TO_PLAN["29.00"]).toBe("standard_plus");
    expect(MOLLIE_AMOUNT_TO_PLAN["69.00"]).toBe("pro_69");
    expect(MOLLIE_AMOUNT_TO_PLAN["119.00"]).toBe("pro_plus");
    expect(MOLLIE_AMOUNT_TO_PLAN["199.00"]).toBe("entreprise");
  });

  it("planAtLeast ordonne les paliers", () => {
    expect(planAtLeast("standard", "essentiel")).toBe(true);
    expect(planAtLeast("standard", "standard_plus")).toBe(false);
    expect(planAtLeast("premium", "standard_plus")).toBe(true);
    expect(planAtLeast("pro_plus", "pro_69")).toBe(true);
    expect(planAtLeast("pro_69", "pro_plus")).toBe(false);
  });
});
