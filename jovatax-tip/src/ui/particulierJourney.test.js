// @ts-check
import { describe, expect, it } from "vitest";
import {
  buildMissingHighlights,
  buildParticulierHomeModel,
  docNeedLevel,
  normalizeDocStatut,
  pickNextAction,
  profilePanesVisibility,
} from "./particulierJourney.js";

describe("particulierJourney", () => {
  it("masque panneaux indépendant pour salarié pur", () => {
    const v = profilePanesVisibility({
      modules: { ippSalarie: true, selfEmployedTax: false, vat: false, accounting: false },
      primarySituation: "salarie",
    });
    expect(v.showIndepOnly).toBe(false);
    expect(v.showCaHtva).toBe(false);
    expect(v.showEmployee).toBe(true);
  });

  it("mixte : salarié + indépendant accessoire sans double panneau confus", () => {
    const v = profilePanesVisibility({
      modules: { ippSalarie: true, selfEmployedTax: true },
      primarySituation: "mixte",
    });
    expect(v.showMixte).toBe(true);
    expect(v.showIndepOnly).toBe(true);
  });

  it("normalise envoyé → ajouté ; jamais auto-validé", () => {
    expect(normalizeDocStatut("envoyé")).toBe("ajouté");
    expect(normalizeDocStatut("validé")).toBe("validé");
    expect(normalizeDocStatut("à fournir")).toBe("à fournir");
  });

  it("docNeedLevel required / conditional / optional", () => {
    expect(docNeedLevel({ obligatoire: true })).toBe("required");
    expect(docNeedLevel({ conditional: true })).toBe("conditional");
    expect(docNeedLevel({})).toBe("optional");
  });

  it("missing highlights priorise docs obligatoires et n’invente pas de montants", () => {
    const missing = buildMissingHighlights({
      docs: [
        { id: "1", nom: "Fiche 281.10", obligatoire: true, statut: "à fournir", aide: "Employeur" },
        { id: "2", nom: "Optionnel", obligatoire: false, statut: "à fournir" },
      ],
      hasRevenueInput: false,
      expectImmo: false,
    });
    expect(missing.some((m) => m.title === "Fiche 281.10")).toBe(true);
    expect(missing.some((m) => m.id === "fiscal-inputs")).toBe(true);
    expect(missing.every((m) => !/0\s*€/.test(m.detail || ""))).toBe(true);
  });

  it("pickNextAction → doc urgent puis assistant si rien", () => {
    const next = pickNextAction({
      missing: [{ id: "doc-1", title: "Fiche", detail: "x", urgent: true }],
    });
    expect(next.target).toBe("finances");
    expect(next.title).toMatch(/Fournir/);

    const idle = pickNextAction({ missing: [] });
    expect(idle.target).toBe("ai");
  });

  it("home model salarié+enfant contextuel (docs enfant conditionnels)", () => {
    const model = buildParticulierHomeModel({
      taxState: {
        primaryLabel: "Salarié",
        coverage: "PARTIAL",
        modules: { ippSalarie: true, selfEmployedTax: false },
      },
      prenom: "Léa",
      docs: [
        { id: "ouv-1", nom: "Fiche 281.10", obligatoire: true, statut: "à fournir" },
        {
          id: "enfant-1",
          nom: "Attestation frais de garde",
          obligatoire: false,
          conditional: true,
          statut: "à fournir",
          aide: "Si tu as un enfant à charge",
        },
      ],
      hasRevenueInput: false,
    });
    expect(model.situation.greeting).toContain("Léa");
    expect(model.panes.showIndepOnly).toBe(false);
    expect(model.nextAction.urgent).toBe(true);
    expect(model.missing.some((m) => m.title.includes("garde"))).toBe(true);
  });
});
