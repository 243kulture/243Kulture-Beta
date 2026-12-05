import { describe, expect, it } from "vitest";
import { FISCAL_SITUATIONS } from "./situations.js";
import { resolveActiveModules } from "./modules.js";
import { buildFiscalContext } from "./context.js";
import { buildOnemGuidance } from "../social/onemGuidance.js";
import { createProfile } from "../profile.js";

describe("multiProfile", () => {
  it("déclare 13 situations produit", () => {
    expect(FISCAL_SITUATIONS).toHaveLength(13);
  });

  it("active TVA seulement pour indépendant", () => {
    const ind = resolveActiveModules({ onboarding: { profilType: "independant", primarySituation: "independant" } });
    expect(ind.modules.vat).toBe(true);
    expect(ind.modules.socialOnem).toBe(false);
    const sal = resolveActiveModules({ onboarding: { profilType: "simplifie", sousProfil: "ouvrier" } });
    expect(sal.modules.vat).toBe(false);
    expect(sal.modules.ippSalarie).toBe(true);
  });

  it("sépare ONEM du fiscal pour chômeur + complément", () => {
    const ctx = resolveActiveModules({
      onboarding: {
        profilType: "simplifie",
        sousProfil: "chomeur",
        revenueFlags: { complementPro: true },
      },
    });
    expect(ctx.modules.socialOnem).toBe(true);
    const onem = buildOnemGuidance({ modules: ctx.modules, revenueFlags: ctx.revenueFlags, primarySituation: ctx.primarySituation });
    expect(onem.some((i) => i.domain === "ONEM")).toBe(true);
    expect(onem.some((i) => i.status === "RULE_CONFLICT")).toBe(true);
  });

  it("buildFiscalContext lit le profil sans casser l'existant", () => {
    const profile = createProfile({ "activity.taxpayerType": "independant" });
    const ctx = buildFiscalContext({ profile, onboarding: { profilType: "independant" } });
    expect(ctx.modules.accounting).toBe(true);
  });
});
