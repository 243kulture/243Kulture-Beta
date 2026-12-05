// @ts-check
import { describe, expect, it } from "vitest";
import { buildTaxProfileState } from "../engine/multiProfile/taxProfileState.js";
import { deriveLegacyOnboarding } from "./onboarding/progressiveFlow.js";
import {
  buildIndepNavItems,
  clampNavKey,
  normalizeLegalStructure,
  resolveIndepNav,
  resolveSimplifieSections,
  splitIndepMobileNav,
  structureDisplayCopy,
  workspaceSituationLabel,
} from "./workspaceNav.js";
import { profilePanesVisibility } from "./particulierJourney.js";

describe("workspaceNav · structure", () => {
  it("normalise legalStructure ; ignore travailleur ASBL (pas d’entité)", () => {
    expect(normalizeLegalStructure("asbl")).toBe("asbl");
    expect(normalizeLegalStructure("travailleur_asbl")).toBe(null);
    expect(normalizeLegalStructure(undefined)).toBe(null);
  });

  it("copy ASBL ≠ société ≠ PP", () => {
    expect(structureDisplayCopy("asbl").invoiceTab).toBe("Recettes");
    expect(structureDisplayCopy("asbl").expenseTab).toBe("Charges");
    expect(structureDisplayCopy("societe").invoiceTab).toBe("Factures");
    expect(structureDisplayCopy("pp").homeEyebrow).toMatch(/payer/i);
    expect(structureDisplayCopy("asbl").bannerNote).toMatch(/entité/i);
    expect(structureDisplayCopy("societe").bannerNote).toMatch(/société/i);
  });
});

describe("workspaceNav · Independant tabs", () => {
  const FakeIcon = () => null;
  const ICONS = [
    { cle: "accueil", Icone: FakeIcon },
    { cle: "factures", Icone: FakeIcon },
    { cle: "depenses", Icone: FakeIcon },
    { cle: "impots", Icone: FakeIcon },
    { cle: "assistant", Icone: FakeIcon },
    { cle: "banque", Icone: FakeIcon },
    { cle: "comptable_espace", Icone: FakeIcon },
    { cle: "portail_pro", Icone: FakeIcon },
  ];

  it("indépendant PP : Factures/Dépenses/Auto + Impôts/Assistant/Comptable ; pas Mes clients", () => {
    const derived = deriveLegacyOnboarding({
      isIndependent: true,
      independentRegime: "principal",
      legalStructure: "pp",
      nombreBiens: 0,
    });
    const taxState = buildTaxProfileState(derived);
    const nav = resolveIndepNav({ taxState, comptablePortal: false });
    expect(nav.keys).toEqual([
      "accueil",
      "factures",
      "depenses",
      "impots",
      "assistant",
      "banque",
      "comptable_espace",
    ]);
    expect(nav.labels.factures).toBe("Factures");
    expect(nav.showInvoiceFab).toBe(true);
    expect(nav.structure).toBe("pp");
  });

  it("société : même ops pro, copy société", () => {
    const taxState = buildTaxProfileState(
      deriveLegacyOnboarding({
        isIndependent: true,
        independentRegime: "principal",
        legalStructure: "societe",
        entityIdentity: { name: "SRL Demo", bce: "0123" },
        nombreBiens: 0,
      })
    );
    const nav = resolveIndepNav({ taxState });
    expect(nav.keys).toContain("factures");
    expect(nav.keys).toContain("depenses");
    expect(nav.copy.tagline).toMatch(/société/i);
    expect(nav.structureLabel).toBe("Société");
    expect(taxState.modules.selfEmployedTax).toBe(true);
    expect(taxState.modules.vat).toBe(true);
  });

  it("ASBL entité : Recettes/Charges ; modules pro conservés (≠ travailleur ASBL)", () => {
    const entity = buildTaxProfileState(
      deriveLegacyOnboarding({
        isIndependent: true,
        independentRegime: "principal",
        legalStructure: "asbl",
        nombreBiens: 0,
      })
    );
    const nav = resolveIndepNav({ taxState: entity });
    expect(nav.labels.factures).toBe("Recettes");
    expect(nav.labels.depenses).toBe("Charges");
    expect(nav.bannerNote).toMatch(/entité/i);
    expect(entity.modules.selfEmployedTax).toBe(true);

    const worker = buildTaxProfileState(
      deriveLegacyOnboarding({
        isIndependent: false,
        proSituation: "travailleur_asbl",
        nombreBiens: 0,
      })
    );
    expect(worker.legalStructure).toBe(null);
    expect(worker.modules.selfEmployedTax).toBe(false);
    const simplifie = resolveSimplifieSections(worker);
    expect(simplifie.sections.immo).toBe(false);
    expect(simplifie.showIndepFiscalPanes).toBe(false);
  });

  it("complémentaire + chip salarié : shell indep, nav pro, label cumul", () => {
    const taxState = buildTaxProfileState(
      deriveLegacyOnboarding({
        isIndependent: true,
        independentRegime: "complementaire",
        legalStructure: "pp",
        secondarySituations: ["salarie"],
        revenueFlags: { complementPro: true },
        nombreBiens: 0,
      })
    );
    const nav = resolveIndepNav({ taxState });
    expect(nav.isCumul).toBe(true);
    expect(nav.tagline).toMatch(/complémentaire/i);
    expect(nav.keys).toContain("factures");
    expect(workspaceSituationLabel(taxState, 0)).toMatch(/complémentaire/);
  });

  it("legacy sans legalStructure : copy défaut + toutes ops (non-régression)", () => {
    const taxState = buildTaxProfileState({
      profilType: "independant",
      primarySituation: "independant",
      complete: true,
    });
    expect(taxState.legalStructure).toBe(null);
    const nav = resolveIndepNav({ taxState });
    expect(nav.structure).toBe(null);
    expect(nav.keys).toContain("factures");
    expect(nav.keys).toContain("banque");
    expect(nav.copy.invoiceVerb).toBe("Facturer");
    expect(nav.tagline).toBe("ta compta, sans compta");
  });

  it("portail comptable ajoute Mes clients sans retirer le reste", () => {
    const taxState = buildTaxProfileState({ profilType: "independant" });
    const nav = resolveIndepNav({ taxState, comptablePortal: true });
    expect(nav.keys).toContain("portail_pro");
    expect(nav.labels.portail_pro).toBe("Mes clients");
    const items = buildIndepNavItems(nav, ICONS);
    expect(items.map((i) => i.cle)).toContain("portail_pro");
  });

  it("mobile : 4 primaires + Plus ; clamp si onglet caché", () => {
    const taxState = buildTaxProfileState({ profilType: "independant" });
    const nav = resolveIndepNav({ taxState, comptablePortal: true });
    const items = buildIndepNavItems(nav, ICONS);
    const mob = splitIndepMobileNav(items, "impots");
    expect(mob.primary).toHaveLength(4);
    expect(mob.primary.map((p) => p.cle)).toEqual([
      "accueil",
      "factures",
      "depenses",
      "assistant",
    ]);
    expect(mob.plus.map((p) => p.cle)).toContain("impots");
    expect(mob.plusActive).toBe(true);
    expect(clampNavKey("factures", nav.keys)).toBe("factures");
    expect(clampNavKey("ghost", nav.keys)).toBe("accueil");
  });
});

describe("workspaceNav · Simplifie (panes)", () => {
  it("salarié pur : pas de panes indep ; docs/impôts/ai OK", () => {
    const taxState = buildTaxProfileState({
      profilType: "simplifie",
      sousProfil: "ouvrier",
      primarySituation: "salarie",
    });
    const sec = resolveSimplifieSections(taxState);
    expect(sec.showIndepFiscalPanes).toBe(false);
    expect(sec.sections.finances).toBe(true);
    expect(sec.sections.impots).toBe(true);
    expect(sec.sections.immo).toBe(false);
    const panes = profilePanesVisibility(taxState);
    expect(panes.showPeppol).toBe(false);
    expect(panes.showTvaPro).toBe(false);
  });

  it("mixte chômage + complément : panes indep sans nav Factures (shell simplifie)", () => {
    const taxState = buildTaxProfileState({
      profilType: "multi",
      sousProfil: "chomeur",
      primarySituation: "chomage_activite_accessoire",
      revenueFlags: { complementPro: true },
    });
    expect(taxState.modules.selfEmployedTax).toBe(true);
    const sec = resolveSimplifieSections(taxState);
    expect(sec.showIndepFiscalPanes).toBe(true);
    // Pas d’onglet Factures dans ce shell — panes hub seulement
    expect(sec.shell).toBe("simplifie");
  });

  it("propriétaire : section immo", () => {
    const taxState = buildTaxProfileState({
      profilType: "proprietaire",
      nombreBiens: 1,
      primarySituation: "immobilier",
    });
    expect(resolveSimplifieSections(taxState).sections.immo).toBe(true);
  });
});
