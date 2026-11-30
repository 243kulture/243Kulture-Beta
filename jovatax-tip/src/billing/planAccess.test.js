import { describe, expect, it, vi } from "vitest";
import {
  effectivePlan,
  effectivePlanWithServer,
  canSelectPlan,
  canActivatePaidPlan,
  assistantAiProviderStatus,
  normalizePlan,
  isPremiumLike,
} from "./planAccess.js";
import { canUse } from "../engine/premium.js";

describe("planAccess", () => {
  it("refuse plan payant sans source mollie/admin", () => {
    expect(effectivePlan({ plan: "premium", plan_source: "demo_toggle" })).toBe("essentiel");
    expect(effectivePlan({ plan: "premium", plan_source: "mollie" })).toBe("standard_plus");
    expect(effectivePlan({ plan: "pro_plus", plan_source: "admin" })).toBe("pro_plus");
    expect(effectivePlan({ plan: "standard", plan_source: "mollie" })).toBe("standard");
  });

  it("grant admin survit cancelled/past_due ; mollie non", () => {
    expect(
      effectivePlan({ plan: "pro_plus", plan_source: "admin", subscription_status: "past_due" })
    ).toBe("pro_plus");
    expect(
      effectivePlan({ plan: "pro_plus", plan_source: "mollie", subscription_status: "past_due" })
    ).toBe("essentiel");
  });

  it("serveur gagne sur toggle client", () => {
    expect(
      effectivePlanWithServer(
        { plan: "premium", plan_source: "demo_toggle" },
        { server: true, plan: "essentiel", premium: false }
      )
    ).toBe("essentiel");
    expect(
      effectivePlanWithServer(
        { plan: "essentiel", plan_source: "default" },
        { server: true, plan: "standard_plus", premium: true }
      )
    ).toBe("standard_plus");
    expect(effectivePlanWithServer({ plan: "premium", plan_source: "mollie" }, null)).toBe("standard_plus");
  });

  it("bloque activation payante en persistance sans Mollie (choix UI séparé)", () => {
    vi.stubEnv("VITE_MOLLIE_READY", "");
    expect(canSelectPlan("premium", true)).toBe(false);
    expect(canActivatePaidPlan("standard", true)).toBe(false);
    expect(canActivatePaidPlan("pro_plus", true)).toBe(false);
    expect(canSelectPlan("essentiel", true)).toBe(true);
    vi.unstubAllEnvs();
  });

  it("ne présente pas de LLM cloud absent", () => {
    const s = assistantAiProviderStatus();
    expect(s.llmProvider).toBe(false);
    expect(s.deterministicEngines).toBe(true);
  });

  it("alias premium + isPremiumLike", () => {
    expect(normalizePlan("premium")).toBe("standard_plus");
    expect(isPremiumLike("premium")).toBe(true);
    expect(isPremiumLike("standard")).toBe(false);
    expect(canUse("premium", "assistant_premium")).toBe(true);
    expect(canUse("essentiel", "assistant_premium")).toBe(false);
  });
});
