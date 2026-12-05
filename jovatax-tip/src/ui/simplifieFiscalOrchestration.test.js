import { describe, expect, it } from "vitest";
import { buildSimplifieFiscalWorkspace, buildUnifiedFiscalSummary, profileForTaxpayerSlice } from "./simplifieFiscalOrchestration.js";
import { buildTaxProfileState } from "../engine/multiProfile/taxProfileState.js";
import { profileFromOnboarding, getValue } from "../engine/profile.js";

describe("Simplifié fiscal orchestration", () => {
  it("salarié : une tranche IPP, net pro masqué, advisor branché", () => {
    const profilFiscal = profileFromOnboarding({ profil: "simplifie", sousProfil: "ouvrier" });
    const taxState = buildTaxProfileState({ profilType: "simplifie", sousProfil: "ouvrier" }, profilFiscal);
    const ws = buildSimplifieFiscalWorkspace({ taxState, profilFiscal, plan: "essentiel" });
    expect(ws.slices).toHaveLength(1);
    expect(ws.slices[0].source).toBe("ipp_principale");
    expect(ws.netPrincipal.hidden).toBe(true);
    expect(ws.conseils.result.items).toBeDefined();
    expect(ws.unified).toBeNull();
  });

  it("mixte : deux tranches + synthèse indicative traçable", () => {
    const profilFiscal = profileFromOnboarding({ profil: "simplifie", sousProfil: "chomeur" });
    const taxState = buildTaxProfileState(
      { profilType: "simplifie", sousProfil: "chomeur", revenueFlags: { complementPro: true }, secondarySituations: ["independant"] },
      profilFiscal
    );
    const ws = buildSimplifieFiscalWorkspace({
      taxState,
      profilFiscal,
      caAccessoireAnnuelHt: 12_000,
    });
    expect(ws.slices).toHaveLength(2);
    expect(ws.unified?.rows).toHaveLength(2);
    expect(ws.unified.totalProvisionIndicative).toBeGreaterThan(0);
    expect(ws.unified.disclaimer).toMatch(/séparément/i);
    expect(ws.slices[1].selfEmployed).toBe(true);
    expect(ws.slices[1].net.hidden).toBeFalsy();
  });

  it("particulier : type orchestration sans module pro", () => {
    const profilFiscal = profileFromOnboarding({ profil: "particulier", sousProfil: "particulier" });
    const taxState = buildTaxProfileState({ profilType: "particulier", primarySituation: "particulier" }, profilFiscal);
    const p = profileForTaxpayerSlice(profilFiscal, "particulier");
    expect(getValue(p, "activity.taxpayerType")).toBe("particulier");
    const ws = buildSimplifieFiscalWorkspace({ taxState, profilFiscal });
    expect(taxState.modules.vat).toBe(false);
    expect(ws.slices[0].taxpayerType).toBe("particulier");
  });

  it("buildUnifiedFiscalSummary null si une seule tranche", () => {
    expect(buildUnifiedFiscalSummary([{ source: "a", label: "A", dashboard: { result: { analysis: { annual: { provision: 1 } } } } }])).toBeNull();
  });
});
