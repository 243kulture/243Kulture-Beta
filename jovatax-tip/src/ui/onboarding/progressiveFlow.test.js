import { describe, expect, it } from "vitest";
import {
  nextProgressiveStep,
  prevProgressiveStep,
  deriveLegacyOnboarding,
  availableCumulChips,
  applyCumulSelection,
  resumeProgressiveEtape,
  workspaceEtapeFromOnboarding,
  shouldSkipCumuls,
} from "./progressiveFlow.js";
import { buildTaxProfileState, normalizeOnboardingTax } from "../../engine/multiProfile/taxProfileState.js";

describe("progressiveFlow U1", () => {
  it("Q1 oui → régime → structure → logement (PP)", () => {
    expect(nextProgressiveStep("indep", { isIndependent: true })).toBe("regime");
    expect(nextProgressiveStep("regime", { independentRegime: "principal" })).toBe("structure");
    expect(nextProgressiveStep("structure", { legalStructure: "pp" })).toBe("logement");
  });

  it("Q1 oui + société → identity puis logement", () => {
    expect(nextProgressiveStep("structure", { legalStructure: "societe" })).toBe("entityIdentity");
    expect(nextProgressiveStep("entityIdentity", {})).toBe("logement");
    expect(nextProgressiveStep("structure", { legalStructure: "asbl" })).toBe("entityIdentity");
  });

  it("Q1 non → proSituation → logement → cumuls", () => {
    expect(nextProgressiveStep("indep", { isIndependent: false })).toBe("proSituation");
    expect(nextProgressiveStep("proSituation", { proSituation: "salarie" })).toBe("logement");
    expect(nextProgressiveStep("logement", { isIndependent: false, nombreBiens: 0 })).toBe("cumuls");
  });

  it("retour ne saute pas les branches", () => {
    expect(prevProgressiveStep("regime", {})).toBe("indep");
    expect(prevProgressiveStep("logement", { isIndependent: true, legalStructure: "pp" })).toBe("structure");
    expect(
      prevProgressiveStep("logement", { isIndependent: true, legalStructure: "societe" })
    ).toBe("entityIdentity");
    expect(prevProgressiveStep("logement", { isIndependent: false })).toBe("proSituation");
  });

  it("indépendant PP principal → shell independant + modules TVA", () => {
    const derived = deriveLegacyOnboarding({
      isIndependent: true,
      independentRegime: "principal",
      legalStructure: "pp",
      nombreBiens: 0,
    });
    expect(derived.profilType).toBe("independant");
    expect(derived.primarySituation).toBe("independant");
    expect(derived.legalStructure).toBe("pp");
    expect(workspaceEtapeFromOnboarding(derived)).toBe("independant");
    const st = buildTaxProfileState(normalizeOnboardingTax(derived));
    expect(st.modules.vat).toBe(true);
    expect(st.modules.selfEmployedTax).toBe(true);
  });

  it("indépendant société conserve legalStructure sans couper TVA (pas dirigeant modules)", () => {
    const derived = deriveLegacyOnboarding({
      isIndependent: true,
      independentRegime: "principal",
      legalStructure: "societe",
      entityIdentity: { name: "Ma SRL", bce: "BE0123456789" },
      nombreBiens: 0,
    });
    expect(derived.legalStructure).toBe("societe");
    expect(derived.primarySituation).toBe("independant");
    expect(derived.entityIdentity.name).toBe("Ma SRL");
    const st = buildTaxProfileState(normalizeOnboardingTax(derived));
    expect(st.modules.vat).toBe(true);
  });

  it("ASBL entité ≠ travailleur ASBL", () => {
    const entity = deriveLegacyOnboarding({
      isIndependent: true,
      independentRegime: "principal",
      legalStructure: "asbl",
      nombreBiens: 0,
    });
    expect(entity.legalStructure).toBe("asbl");
    expect(entity.sousProfil).toBe(null);
    expect(entity.profilType).toBe("independant");

    const worker = deriveLegacyOnboarding({
      isIndependent: false,
      proSituation: "asbl_worker",
      nombreBiens: 0,
    });
    expect(worker.sousProfil).toBe("asbl");
    expect(worker.profilType).toBe("simplifie");
    expect(worker.legalStructure).toBe(null);
    expect(worker.primarySituation).toBe("salarie");
  });

  it("salarié + propriétaire (biens) + complément → multi + modules", () => {
    const base = {
      isIndependent: false,
      proSituation: "salarie",
      nombreBiens: 1,
    };
    const cumul = applyCumulSelection(["complementPro"], base);
    const derived = deriveLegacyOnboarding({ ...base, ...cumul });
    expect(derived.profilType).toBe("multi");
    expect(derived.revenueFlags.complementPro).toBe(true);
    expect(derived.secondarySituations).toContain("independant");
    const st = buildTaxProfileState(normalizeOnboardingTax(derived));
    expect(st.modules.ippSalarie).toBe(true);
    expect(st.modules.selfEmployedTax).toBe(true);
    expect(st.modules.ippImmobilier).toBe(true);
  });

  it("employé + owner sans complément → simplifie + immo", () => {
    const derived = deriveLegacyOnboarding({
      isIndependent: false,
      proSituation: "ouvrier",
      nombreBiens: 2,
      revenueFlags: {},
      secondarySituations: [],
    });
    expect(derived.profilType).toBe("simplifie");
    expect(derived.sousProfil).toBe("ouvrier");
    expect(derived.revenueFlags.immobilier).toBe(true);
    const st = buildTaxProfileState(normalizeOnboardingTax(derived));
    expect(st.modules.ippImmobilier).toBe(true);
    expect(st.modules.vat).toBe(false);
  });

  it("particulier locataire → particulier shell simplifie", () => {
    const derived = deriveLegacyOnboarding({
      isIndependent: false,
      proSituation: "particulier",
      nombreBiens: 0,
    });
    expect(derived.profilType).toBe("particulier");
    expect(workspaceEtapeFromOnboarding(derived)).toBe("simplifie");
    const st = buildTaxProfileState(normalizeOnboardingTax(derived));
    expect(st.primarySituation).toBe("particulier");
    expect(st.modules.accounting).toBe(false);
  });

  it("CPAS mappe vers particulier (pas ONEM)", () => {
    const derived = deriveLegacyOnboarding({
      isIndependent: false,
      proSituation: "cpas",
      nombreBiens: 0,
    });
    expect(derived.profilType).toBe("particulier");
    expect(derived.sousProfil).toBe("particulier");
    const st = buildTaxProfileState(normalizeOnboardingTax(derived));
    expect(st.modules.socialOnem).toBe(false);
  });

  it("cumuls n'offrent pas complément indep si déjà indépendant", () => {
    const chips = availableCumulChips({ isIndependent: true, independentRegime: "principal", nombreBiens: 0 });
    expect(chips.find((c) => c.id === "complementPro")).toBeFalsy();
    expect(chips.find((c) => c.id === "salarie")).toBeTruthy();
    expect(chips.find((c) => c.id === "mobilier")).toBeTruthy();
  });

  it("cumuls n'offrent pas immo si biens déjà renseignés", () => {
    const chips = availableCumulChips({ isIndependent: false, nombreBiens: 2 });
    expect(chips.find((c) => c.id === "immobilier")).toBeFalsy();
    expect(chips.find((c) => c.id === "complementPro")).toBeTruthy();
  });

  it("normalizeOnboardingTax persiste les champs U1", () => {
    const ob = normalizeOnboardingTax({
      isIndependent: true,
      independentRegime: "complementaire",
      legalStructure: "pp",
      flowVersion: 2,
      profilType: "independant",
      step: "logement",
    });
    expect(ob.independentRegime).toBe("complementaire");
    expect(ob.legalStructure).toBe("pp");
    expect(ob.flowVersion).toBe(2);
    expect(ob.step).toBe("logement");
  });

  it("resume : new flow vs legacy", () => {
    expect(resumeProgressiveEtape({ step: "regime", flowVersion: 2 })).toBe("regime");
    expect(resumeProgressiveEtape({ step: "sousProfil", profilType: "multi" })).toBe("sousProfil");
    expect(resumeProgressiveEtape({ complete: true, profilType: "independant" })).toBe("independant");
    expect(resumeProgressiveEtape({})).toBe("indep");
  });

  it("shouldSkipCumuls avec flag forcé seulement", () => {
    expect(shouldSkipCumuls({ isIndependent: false, nombreBiens: 0 })).toBe(false);
    expect(shouldSkipCumuls({ skipCumuls: true })).toBe(true);
    expect(shouldSkipCumuls({ isIndependent: true })).toBe(false);
  });
});
