// @ts-check
/**
 * Personas obligatoires parcours particulier (bilan).
 * Missing ≠ 0 ; isolation comptes = preuves existantes (non rejouées ici).
 */
import { describe, expect, it } from "vitest";
import { buildTaxProfileState } from "../engine/multiProfile/taxProfileState.js";
import { buildParticulierHomeModel, profilePanesVisibility, normalizeDocStatut } from "./particulierJourney.js";
import { fiscalResultState, formatMoney, moneyKind } from "./moneyDisplay.js";

const personas = [
  {
    id: "salarie",
    onboarding: { profilType: "simplifie", sousProfil: "ouvrier" },
    expectIndep: false,
  },
  {
    id: "salarie_enfant",
    onboarding: { profilType: "simplifie", sousProfil: "ouvrier" },
    docs: [
      { id: "ouv-1", nom: "281.10", obligatoire: true, statut: "à fournir" },
      { id: "ouv-enfant", nom: "Frais de garde", conditional: true, statut: "à fournir" },
    ],
    expectIndep: false,
  },
  {
    id: "demandeur_emploi",
    onboarding: { profilType: "simplifie", sousProfil: "chomeur" },
    expectIndep: false,
  },
  {
    id: "sans_revenus_pro",
    onboarding: { profilType: "particulier", primarySituation: "particulier" },
    expectIndep: false,
  },
  {
    id: "bailleur",
    onboarding: { profilType: "proprietaire", nombreBiens: 1, sousProfil: "particulier" },
    expectImmo: true,
    expectIndep: false,
  },
  {
    id: "multi",
    onboarding: {
      profilType: "multi",
      sousProfil: "ouvrier",
      revenueFlags: { complementPro: true },
      secondarySituations: ["independant"],
    },
    expectIndep: true,
  },
  {
    id: "incomplete",
    onboarding: { profilType: "simplifie", sousProfil: "ouvrier" },
    incomplete: true,
  },
  {
    id: "real_zero",
    onboarding: { profilType: "simplifie", sousProfil: "ouvrier" },
    realZero: true,
  },
];

describe("parcours particulier — personas bilan", () => {
  for (const p of personas) {
    it(`persona ${p.id}`, () => {
      const taxState = buildTaxProfileState(p.onboarding);
      const panes = profilePanesVisibility(taxState);
      if (p.expectIndep === false) expect(panes.showIndepOnly).toBe(false);
      if (p.expectIndep === true) expect(panes.showIndepOnly).toBe(true);
      if (p.expectImmo) expect(panes.showImmo || taxState.modules.ippImmobilier).toBe(true);

      const docs = p.docs || [
        { id: "d1", nom: "Doc", obligatoire: true, statut: p.incomplete ? "à fournir" : "ajouté" },
      ];
      const model = buildParticulierHomeModel({
        taxState,
        prenom: "Test",
        docs,
        expectImmo: !!p.expectImmo,
        hasRevenueInput: !!p.realZero,
        immoSummary: p.expectImmo ? { biensCount: 0, loyerAttendu: null, missingCount: 0 } : null,
      });

      if (p.incomplete) {
        expect(model.missing.length).toBeGreaterThan(0);
        expect(model.nextAction.urgent || model.missing.some((m) => m.urgent)).toBe(true);
      }
      if (p.id === "salarie_enfant") {
        expect(model.missing.some((m) => /garde/i.test(m.title))).toBe(true);
      }
      if (p.realZero) {
        expect(moneyKind(0)).toBe("realZero");
        expect(formatMoney(0).text).toMatch(/0/);
        expect(fiscalResultState({ hasInputs: true, amount: 0, confidenceStatus: "CONFIRMED" })).toBe("realZero");
        expect(formatMoney(null).text).not.toMatch(/^0/);
      } else {
        // Missing never confused with zero in home model details
        for (const m of model.missing) {
          expect(m.detail || "").not.toMatch(/^0[,.]00\s*€/);
        }
      }
      expect(normalizeDocStatut("envoyé")).toBe("ajouté");
    });
  }
});
