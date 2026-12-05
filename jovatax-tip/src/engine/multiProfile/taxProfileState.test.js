import { describe, expect, it } from "vitest";
import { buildTaxProfileState, normalizeOnboardingTax, dashboardTaxpayerType } from "./taxProfileState.js";

describe("taxProfileState V1", () => {
  it("active salarié et indépendant via primarySituation", () => {
    const sal = buildTaxProfileState({ profilType: "simplifie", sousProfil: "ouvrier" });
    expect(sal.modules.ippSalarie).toBe(true);
    expect(sal.modules.vat).toBe(false);
    const ind = buildTaxProfileState({ profilType: "independant", primarySituation: "independant" });
    expect(ind.modules.vat).toBe(true);
    expect(dashboardTaxpayerType(ind)).toBe("independant");
  });

  it("supporte situation mixte (secondaire indépendant)", () => {
    const ob = normalizeOnboardingTax({
      profilType: "simplifie",
      sousProfil: "ouvrier",
      revenueFlags: { complementPro: true },
      secondarySituations: ["independant"],
    });
    const st = buildTaxProfileState(ob);
    expect(st.modules.selfEmployedTax).toBe(true);
    expect(st.secondarySituations).toContain("independant");
  });

  it("particulier sans modules pro", () => {
    const st = buildTaxProfileState({ profilType: "particulier", primarySituation: "particulier" });
    expect(st.modules.accounting).toBe(false);
    expect(st.primarySituation).toBe("particulier");
  });

  it("propriétaire → situation immobilier + flag", () => {
    const ob = normalizeOnboardingTax({ profilType: "proprietaire", nombreBiens: 2, sousProfil: "particulier" });
    expect(ob.primarySituation).toBe("immobilier");
    expect(ob.revenueFlags.immobilier).toBe(true);
    const st = buildTaxProfileState(ob);
    expect(st.primarySituation).toBe("immobilier");
  });

  it("reprend l'étape onboarding si fournie", () => {
    const ob = normalizeOnboardingTax({ profilType: "particulier", step: "logement", complete: false });
    expect(ob.step).toBe("logement");
  });

  it("demandeur d'emploi sans complément → chomage_remplacement, sans CA/TVA", () => {
    const st = buildTaxProfileState({ profilType: "simplifie", sousProfil: "chomeur" });
    expect(st.primarySituation).toBe("chomage_remplacement");
    expect(st.modules.selfEmployedTax).toBe(false);
    expect(st.modules.vat).toBe(false);
    expect(st.modules.socialOnem).toBe(true);
  });

  it("pensionné → retraite, couverture A_VENIR, pas de modules pro", () => {
    const st = buildTaxProfileState({ profilType: "simplifie", sousProfil: "pensionne" });
    expect(st.primarySituation).toBe("retraite");
    expect(st.coverage).toBe("A_VENIR");
    expect(st.modules.vat).toBe(false);
    expect(st.modules.accounting).toBe(false);
  });

  it("expose legalStructure / independentRegime pour display U2 (null en legacy)", () => {
    const legacy = buildTaxProfileState({ profilType: "independant" });
    expect(legacy.legalStructure).toBe(null);
    expect(legacy.independentRegime).toBe(null);
    const u1 = buildTaxProfileState({
      profilType: "independant",
      primarySituation: "independant",
      legalStructure: "societe",
      independentRegime: "principal",
      entityIdentity: { name: "Demo", bce: "" },
      flowVersion: 2,
      isIndependent: true,
    });
    expect(u1.legalStructure).toBe("societe");
    expect(u1.independentRegime).toBe("principal");
    expect(u1.entityIdentity?.name).toBe("Demo");
    expect(u1.isIndependent).toBe(true);
    expect(u1.modules.vat).toBe(true);
  });
});
