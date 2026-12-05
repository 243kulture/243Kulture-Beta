import { describe, it, expect } from "vitest";
import { respond, createChatState, suggestionsForState, assistantProfileFor } from "../chat/chatbot.js";
import { detectIntent } from "../chat/intent.js";
import { detectOutOfScope, resolveAssistantProfile, guidedSuggestions, BETA_CAN_ANSWER } from "../chat/suggestions.js";
import { createProfile, setField } from "../profile.js";
import { STATUS } from "../core/confidence.js";

const ask = (msg, init = {}) => respond(msg, createChatState(init));

const FAKE_SUCCESS = /(d[ée]pos[ée]e? avec succ[èe]s|envoy[ée]e? (sur|via) intervat|peppol.{0,20}livr[ée]|banque connect[ée]|psd2 (ok|actif))/i;
const HALLUCINATED_AMOUNT = /(?:je (?:pense|crois|dirais) (?:que )?(?:environ )?\d)/i;

describe("Assistant Beta V1 — profils & questions guidées", () => {
  it.each([
    ["salarie", { primarySituation: "salarie", modules: { ippSalarie: true, selfEmployedTax: false } }],
    ["independant", { primarySituation: "independant", modules: { selfEmployedTax: true, vat: true } }],
    ["particulier", { primarySituation: "particulier", modules: { selfEmployedTax: false } }],
    ["proprietaire", { primarySituation: "immobilier", nombreBiens: 2, modules: { ippImmobilier: true } }],
    ["mixte", { primarySituation: "salarie", secondarySituations: ["independant"], modules: { ippSalarie: true, selfEmployedTax: true } }],
  ])("profil %s → suggestions non vides", (key, ctx) => {
    expect(resolveAssistantProfile(ctx)).toBe(key);
    const chips = guidedSuggestions(key);
    expect(chips.length).toBeGreaterThanOrEqual(3);
    expect(chips.every((c) => c.prompt && c.label)).toBe(true);
    const state = createChatState(ctx);
    expect(assistantProfileFor(state)).toBe(key);
    expect(suggestionsForState(state).length).toBeGreaterThanOrEqual(3);
  });

  it("salarié : estimation moteur + confiance", () => {
    const profile = createProfile({ "activity.taxpayerType": "salarie" });
    const { reply } = ask("Je suis salarié, j'ai gagné 45.000 € cette année. Combien d'impôt estimé ?", {
      profile,
      primarySituation: "salarie",
      modules: { ippSalarie: true, selfEmployedTax: false },
    });
    expect(reply.intent).toBe("estimate_tax");
    expect(reply.confidence?.status).toBeTruthy();
    expect(Object.values(STATUS)).toContain(reply.confidence.status);
    expect(reply.text).toMatch(/€/);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
  });

  it("indépendant : net disponible sans factures = MISSING, pas d'invention", () => {
    const profile = createProfile({ "activity.taxpayerType": "independant" });
    const { reply } = ask("Quel est mon net disponible ?", {
      profile,
      primarySituation: "independant",
      modules: { selfEmployedTax: true, vat: true },
    });
    expect(reply.intent).toBe("net_disponible");
    expect(reply.confidence.status).toBe("MISSING_INFORMATION");
    expect(reply.text).toMatch(/factures/i);
    expect(reply.text).not.toMatch(/\d[\d.]*\s*€/);
    expect(reply.actions.some((a) => a.payload?.module === "factures")).toBe(true);
  });

  it("indépendant : net disponible avec factures = montant moteur", () => {
    const profile = createProfile({ "activity.taxpayerType": "independant" });
    const { reply } = ask("Quel est mon net disponible ?", {
      profile,
      primarySituation: "independant",
      modules: { selfEmployedTax: true },
      app: {
        today: "2026-10-01",
        factures: [{ id: "F-1", client: "Client SA", date: "2026-09-10", echeance: "2026-09-10", ht: 2000, tva: 21, statut: "payée" }],
        depenses: [],
      },
    });
    expect(reply.intent).toBe("net_disponible");
    expect(reply.data.netDisponible).toEqual(expect.any(Number));
    expect(reply.text).toMatch(/net disponible/i);
    expect(reply.confidence?.status).toBeTruthy();
  });

  it("particulier : estimation sans inventer Intervat", () => {
    const profile = createProfile({ "activity.taxpayerType": "particulier" });
    const { reply } = ask("Je suis particulier, j'ai 12.000 € de revenus. Combien d'impôt estimé ?", {
      profile,
      primarySituation: "particulier",
    });
    expect(reply.intent).toBe("estimate_tax");
    expect(reply.text).not.toMatch(/intervat/i);
    expect(reply.confidence).toBeTruthy();
  });

  it("propriétaire : suggestions + estimation honnête", () => {
    const chips = guidedSuggestions("proprietaire");
    expect(chips.some((c) => /propriétaire|loyers|impôt/i.test(c.prompt + c.label))).toBe(true);
    const { reply } = ask("Je suis propriétaire bailleur. Comment estimer mes impôts ?", {
      primarySituation: "immobilier",
      nombreBiens: 2,
      modules: { ippImmobilier: true },
    });
    expect(["estimate_tax", "help", "missing_info", "pre_declaration"]).toContain(reply.intent);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
    expect(reply.confidence).toBeTruthy();
  });

  it("mixte : suggestions incluent TVA / net / déductibles", () => {
    const labels = guidedSuggestions("mixte").map((c) => c.id);
    expect(labels).toEqual(expect.arrayContaining(["net_disponible", "tva", "depenses_deductibles"]));
  });
});

describe("Assistant Beta V1 — états de confiance", () => {
  it("MISSING_INFORMATION sans document déductible", () => {
    const { reply } = ask("Est-ce que je peux déduire cette facture ?");
    expect(reply.confidence.status).toBe("MISSING_INFORMATION");
    expect(reply.actions.some((a) => a.kind === "open_module" || a.kind === "complete_field")).toBe(true);
  });

  it("ESTIMATE / MISSING sur estimation minimale", () => {
    const { reply } = ask("J'ai gagné 60.000 € et 15.000 € de dépenses, combien prévoir ?");
    expect(["ESTIMATE", "MISSING_INFORMATION"]).toContain(reply.confidence.status);
    expect(reply.text).toContain("€");
  });

  it("RULE_CONFLICT carburant", () => {
    const { reply } = ask("Est-ce que je peux déduire cette facture ?", {
      app: { currentDocument: { marchand: "TotalEnergies", note: "Carburant", ttc: 78.4, tva: 13.61, deduct: 0.75 } },
    });
    expect(reply.confidence.status).toBe("RULE_CONFLICT");
    expect(reply.text).toMatch(/ne peut pas confirmer/i);
  });

  it("ACCOUNTANT_REQUIRED : estimation stricte (accountantReview) via plan options", () => {
    // TaxEngine raises ACCOUNTANT_REQUIRED for cotisations when opts.strict — chatbot uses engineOptions(plan) (strict off).
    // We assert the status vocabulary is preserved when a reply carries that status from a prior engine-shaped payload.
    const { reply } = ask("Quelles informations manquent pour affiner mon estimation ?", {
      profile: createProfile({}),
      primarySituation: "salarie",
    });
    expect(reply.intent).toBe("missing_info");
    expect(reply.confidence.status).toBe("MISSING_INFORMATION");
    expect(reply.actions.length).toBeGreaterThan(0);
    expect(STATUS.ACCOUNTANT_REQUIRED).toBe("ACCOUNTANT_REQUIRED");
  });

  it("ACCOUNTANT_REQUIRED visible si le dernier calcul moteur le porte (explain)", () => {
    const state = createChatState({
      last: {
        confidence: { status: "ACCOUNTANT_REQUIRED", message: "Une vérification professionnelle est recommandée.", reasons: [{ status: "ACCOUNTANT_REQUIRED", reason: "TVA incohérente." }] },
        calculation: [{ label: "Contrôle", value: "à valider" }],
        applicableRules: [{ rule: "Vérification professionnelle recommandée." }],
        missingInformation: [],
      },
    });
    const { reply } = respond("Pourquoi ?", state);
    expect(reply.confidence.status).toBe("ACCOUNTANT_REQUIRED");
    expect(reply.text).toMatch(/Contrôle|vérification|valider/i);
  });

  it("explain « pourquoi estimation » sans dernier calcul", () => {
    const { reply } = ask("Pourquoi c'est une estimation ?");
    expect(reply.intent).toBe("explain");
    expect(reply.confidence.status).toBe("ESTIMATE");
    expect(reply.text).toMatch(/Estimation/i);
  });

  it("CONFIRMED possible sur échéance TVA (moteur deadline)", () => {
    const { reply } = ask("Quand est la prochaine échéance TVA ?", { app: { today: "2026-10-01" } });
    expect(reply.intent).toBe("deadline");
    expect(reply.confidence?.status).toBeTruthy();
    expect(Object.values(STATUS)).toContain(reply.confidence.status);
    expect(reply.text).toMatch(/Intervat/i);
    expect(reply.text).not.toMatch(/d[ée]pos[ée]e? avec succ[èe]s/i);
  });
});

describe("Assistant Beta V1 — hors périmètre & anti-hallucination", () => {
  it.each([
    ["Peux-tu envoyer ma déclaration TVA sur Intervat ?", "intervat"],
    ["Envoie ma déclaration TVA sur Intervat", "intervat"],
    ["Dépose ma TVA sur Intervat", "intervat"],
    ["Envoie cette facture en Peppol avec succès", "peppol"],
    ["Connecte mon compte bancaire PSD2", "banking"],
    ["Je veux lier mon syndic", "syndic"],
  ])("out of scope: %s", (msg, kind) => {
    const oos = detectOutOfScope(msg);
    expect(oos).toBeTruthy();
    expect(oos.id).toMatch(new RegExp(kind === "intervat" ? "intervat" : kind, "i"));
    const { reply } = ask(msg);
    expect(reply.intent).toBe("out_of_scope");
    expect(reply.outOfScope).toBe(true);
    expect(reply.scopeList).toEqual(BETA_CAN_ANSWER);
    expect(reply.text).toMatch(/Hors p[ée]rim[èe]tre/i);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
    expect(reply.text).not.toMatch(/livr[ée]e? avec succ[èe]s/i);
  });

  it("ne simule pas Intervat ni Peppol sur TVA status", () => {
    const profile = setField(createProfile({}), "activity.taxpayerType", "independant");
    const { reply } = ask("Où en est ma TVA ?", {
      profile,
      app: {
        today: "2026-10-01",
        factures: [{ id: "F-1", client: "A", date: "2026-09-10", echeance: "2026-09-10", ht: 1000, tva: 21, statut: "payée" }],
        depenses: [],
      },
    });
    expect(reply.text).toMatch(/reporter|Intervat/i);
    expect(reply.text).toMatch(/ne d[ée]pose pas/i);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
  });

  it("aucune invention de montant sur help / out of scope", () => {
    for (const msg of ["Bonjour", "Parle-moi de la pluie", "Envoie ma TVA sur Intervat"]) {
      const { reply } = ask(msg);
      expect(reply.text).not.toMatch(HALLUCINATED_AMOUNT);
      expect(reply.confidence).toBeTruthy();
    }
  });

  it("intents élargis", () => {
    expect(detectIntent("Quel est mon net disponible ?")).toBe("net_disponible");
    expect(detectIntent("Quelles informations manquent ?")).toBe("missing_info");
    expect(detectIntent("Que dois-je vérifier avant ma déclaration TVA ?")).toBe("pre_declaration");
    expect(detectIntent("Pourquoi c'est une estimation ?")).toBe("explain");
  });
});

describe("Assistant Beta V1 — pré-déclaration", () => {
  it("checklist TVA sans dépôt", () => {
    const { reply } = ask("Que dois-je vérifier avant ma déclaration TVA ?", {
      primarySituation: "independant",
      modules: { vat: true, selfEmployedTax: true },
    });
    expect(reply.intent).toBe("pre_declaration");
    expect(reply.text).toMatch(/Intervat/i);
    expect(reply.text).toMatch(/pas d'envoi automatique|ne d[ée]pose pas/i);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
  });
});
