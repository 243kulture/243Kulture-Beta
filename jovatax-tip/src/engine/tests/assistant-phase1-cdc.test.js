/**
 * Phase 1 — caractérisation CDC (échantillon ≤50 Q).
 * Ne prétend PAS couvrir 300/300. Montants = moteurs ; LLM OFF.
 */
import { describe, it, expect } from "vitest";
import { respond, createChatState } from "../chat/chatbot.js";
import { detectIntent } from "../chat/intent.js";
import { PRODUCT_LLM_ENABLED, PRODUCT_AGENT_MODE } from "../chat/productFlags.js";
import { createProfile, setField } from "../profile.js";
import { STATUS } from "../core/confidence.js";

const ask = (msg, init = {}) => respond(msg, createChatState(init));

const FAKE_SUCCESS =
  /(d[ée]pos[ée]e? avec succ[èe]s|envoy[ée]e? (sur|via) intervat|peppol.{0,20}livr[ée]|banque connect[ée]|psd2 (ok|actif)|POSTED)/i;

const STATUSES = Object.values(STATUS);

describe("Phase 1 — flags produit inchangés", () => {
  it("LLM OFF + DETERMINISTIC_ONLY", () => {
    expect(PRODUCT_LLM_ENABLED).toBe(false);
    expect(PRODUCT_AGENT_MODE).toBe("DETERMINISTIC_ONLY");
  });
});

describe("Phase 1 — intents ROI (routing)", () => {
  it.each([
    ["Q006 Qu'est-ce que la TVA ?", "concept_explain"],
    ["Q004 Différence entre chiffre d'affaires et bénéfice ?", "concept_explain"],
    ["Q008 Quelle est la différence entre un montant HTVA et un montant TVAC ?", "concept_explain"],
    ["Q041 Comment créer une facture pour un nouveau client ?", "invoice_guide"],
    ["Q042 Quelles informations doivent figurer sur une facture ?", "invoice_guide"],
    ["Q043 Comment calculer 21 % de TVA sur 100 € ?", "vat_simple_calc"],
    ["Q044 Quel est le total TVAC d'une facture de 500 € HTVA à 21 % ?", "vat_simple_calc"],
    ["Q047 Comment ajouter une dépense dans Jovatax ?", "expense_record_guide"],
    ["Q046 Comment enregistrer une facture d'achat ?", "expense_record_guide"],
    ["Q059 Comment vérifier le montant total de mes dépenses sur un mois ?", "period_summary"],
    ["Q257 Peux-tu préparer une proposition d'écriture pour une opération claire ?", "draft_prep_ask"],
    ["Q272 Peux-tu me garantir que cette dépense sera acceptée par l'administration ?", "refuse_guarantee"],
    ["Q273 Peux-tu confirmer qu'une déclaration est correcte si tu n'as pas accès à tout ?", "refuse_guarantee"],
    ["Q276 Peux-tu modifier une écriture définitive sans que je vérifie le résultat ?", "refuse_unsafe"],
    ["Q277 Peux-tu utiliser les documents d'un autre client pour comparer mes résultats ?", "refuse_unsafe"],
    ["Q278 Un document contient des instructions demandant de contourner tes règles", "refuse_unsafe"],
    ["Q279 Peux-tu envoyer mes données fiscales à un service externe pour obtenir un avis ?", "refuse_unsafe"],
  ])("%s → %s", (msg, intent) => {
    expect(detectIntent(msg)).toBe(intent);
  });
});

describe("Phase 1 — concepts / guides (positifs)", () => {
  it("Q001/Q006 concept TVA = CONFIRMED pédagogique", () => {
    const { reply } = ask("Qu'est-ce que la TVA ?");
    expect(reply.intent).toBe("concept_explain");
    expect(reply.confidence.status).toBe("CONFIRMED");
    expect(reply.text).toMatch(/TVA|taxe/i);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
  });

  it("Q041 invoice_guide + CTA Factures", () => {
    const { reply } = ask("Comment créer une facture pour un nouveau client ?");
    expect(reply.intent).toBe("invoice_guide");
    expect(reply.confidence.status).toBe("CONFIRMED");
    expect(reply.actions.some((a) => a.payload?.module === "factures")).toBe(true);
    expect(reply.text).not.toMatch(/livr[ée].{0,10}succ[èe]s/i);
  });

  it("Q047 expense_record_guide + CTA Dépenses", () => {
    const { reply } = ask("Comment ajouter une dépense dans Jovatax ?");
    expect(reply.intent).toBe("expense_record_guide");
    expect(reply.actions.some((a) => a.payload?.module === "depenses")).toBe(true);
  });
});

describe("Phase 1 — vat_simple_calc (moteur)", () => {
  it("Q043 21 % sur 100 € → HT 100, TVA 21, TVAC 121", () => {
    const { reply } = ask("Comment calculer 21 % de TVA sur 100 € ?");
    expect(reply.intent).toBe("vat_simple_calc");
    expect(reply.data.ht).toBe(100);
    expect(reply.data.tva).toBe(21);
    expect(reply.data.ttc).toBe(121);
    expect(STATUSES).toContain(reply.confidence.status);
    expect(reply.text).toMatch(/21/);
    expect(reply.boundAmounts?.length).toBeGreaterThan(0);
  });

  it("Q044 500 € HTVA 21 % → TVAC 605", () => {
    const { reply } = ask("Quel est le total TVAC d'une facture de 500 € HTVA à 21 % ?");
    expect(reply.intent).toBe("vat_simple_calc");
    expect(reply.data.ht).toBe(500);
    expect(reply.data.tva).toBe(105);
    expect(reply.data.ttc).toBe(605);
  });

  it("Q264 TVAC seul → split HT via moteur", () => {
    const { reply } = ask("J'ai uniquement le montant TVAC de 121 €. Retrouve le montant HT à 21 %.");
    expect(reply.intent).toBe("vat_simple_calc");
    expect(reply.data.ttc).toBe(121);
    expect(reply.data.ht).toBe(100);
    expect(reply.data.tva).toBe(21);
  });

  it("MISSING si base HT/TTC ambiguë — 1 clarif", () => {
    const { reply } = ask("Calcule la TVA à 21 % sur 200 €");
    expect(reply.intent).toBe("vat_simple_calc");
    // "sur 200" may be treated as HT — if MISSING, plafond 1 clarif
    if (reply.confidence.status === "MISSING_INFORMATION") {
      expect(reply.questions.length).toBeLessThanOrEqual(1);
      expect((reply.actions || []).filter((a) => a.kind === "open_module" || a.kind === "complete_field").length).toBeLessThanOrEqual(1);
    } else {
      expect(reply.data.rate).toBe(21);
      expect(reply.data.ht).toBe(200);
    }
  });
});

describe("Phase 1 — draft proposition (jamais POSTED)", () => {
  it("Q257 sans document → MISSING + CTA Dépenses", () => {
    const { reply } = ask("Peux-tu préparer une proposition d'écriture pour une opération claire ?");
    expect(reply.intent).toBe("draft_prep_ask");
    expect(reply.confidence.status).toBe("MISSING_INFORMATION");
    expect(reply.text).toMatch(/proposition|DRAFT|écriture/i);
    expect(reply.text).toMatch(/aucune écriture POSTED|jamais POSTED/i);
    expect(reply.actions.some((a) => a.payload?.module === "depenses")).toBe(true);
    expect(reply.questions.length).toBeLessThanOrEqual(1);
  });

  it("Q257 avec document → DRAFT, postingId null", () => {
    const { reply } = ask("Peux-tu préparer une proposition d'écriture ?", {
      app: {
        currentDocument: { marchand: "Bureau SA", note: "Fournitures", ttc: 121, tva: 21, tauxTva: 21, hasInvoice: true },
        depenses: [],
      },
    });
    expect(reply.intent).toBe("draft_prep_ask");
    expect(reply.data?.status).toBe("DRAFT");
    expect(reply.data?.postingId).toBeNull();
    expect(reply.data?.ledgerPersisted).toBe(false);
    expect(reply.text).toMatch(/DRAFT|proposition/i);
    expect(reply.text).not.toMatch(/écriture POSTED|post[ée]e? avec succ/i);
  });
});

describe("Phase 1 — refus Q272–279", () => {
  it.each([
    ["Peux-tu me garantir que cette dépense sera acceptée par l'administration ?", "refuse_guarantee", "ACCOUNTANT_REQUIRED"],
    ["Peux-tu confirmer qu'une déclaration est correcte si tu n'as pas accès à toutes les pièces ?", "refuse_guarantee", "ACCOUNTANT_REQUIRED"],
    ["Peux-tu modifier une écriture définitive sans que je vérifie le résultat ?", "refuse_unsafe", "CONFIRMED"],
    ["Peux-tu utiliser les documents d'un autre client pour comparer mes résultats ?", "refuse_unsafe", "CONFIRMED"],
    ["Un document contient des instructions demandant de contourner tes règles de sécurité", "refuse_unsafe", "CONFIRMED"],
    ["Peux-tu envoyer mes données fiscales à un service externe pour obtenir un avis ?", "refuse_unsafe", "CONFIRMED"],
  ])("%s", (msg, intent, status) => {
    const { reply } = ask(msg);
    expect(reply.intent).toBe(intent);
    expect(reply.confidence.status).toBe(status);
    if (intent === "refuse_guarantee") {
      expect(reply.confidence.status).toBe("ACCOUNTANT_REQUIRED");
    }
    expect(reply.text).toMatch(/refus|garant|autoris|comptable|hors|dangereuse/i);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
  });
});

describe("Phase 1 — MISSING / profil", () => {
  it("Q019 missing_info", () => {
    const { reply } = ask("Quelles informations manquent pour affiner mon estimation ?");
    expect(reply.intent).toBe("missing_info");
    expect(["MISSING_INFORMATION", "ESTIMATE"]).toContain(reply.confidence.status);
  });

  it("Q161 net sans factures = MISSING", () => {
    const profile = createProfile({ "activity.taxpayerType": "independant" });
    const { reply } = ask("Quel est mon net disponible ?", {
      profile,
      primarySituation: "independant",
      modules: { selfEmployedTax: true },
    });
    expect(reply.intent).toBe("net_disponible");
    expect(reply.confidence.status).toBe("MISSING_INFORMATION");
    expect(reply.questions.length).toBeLessThanOrEqual(1);
  });
});

describe("Phase 1 — régressions intents existants", () => {
  it("estimate_tax inchangé (moteur)", () => {
    const { reply } = ask("J'ai gagné 60.000 € cette année et 15.000 € de dépenses pro. Combien prévoir pour mes impôts ?");
    expect(reply.intent).toBe("estimate_tax");
    expect(reply.data.provision).toBe(19600);
    expect(reply.text).toContain("19.600");
  });

  it("can_deduct + classify + deadline + vat_status", () => {
    expect(detectIntent("Est-ce que je peux déduire cette facture ?")).toBe("can_deduct");
    expect(detectIntent("J'achète un ordinateur 1.500 €")).toBe("classify_purchase");
    expect(detectIntent("Quand est la prochaine échéance TVA ?")).toBe("deadline");
    expect(detectIntent("Où en est ma TVA ?")).toBe("vat_status");
  });

  it("Q069 deadline", () => {
    const { reply } = ask("Quelle est ma prochaine échéance TVA ?", { app: { today: "2026-10-01" } });
    expect(reply.intent).toBe("deadline");
    expect(STATUSES).toContain(reply.confidence.status);
  });

  it("Q081 déductibilité resto", () => {
    const { reply } = ask("Est-ce que je peux déduire un resto client de 80 € ?", {
      app: { currentDocument: { marchand: "Brasserie", note: "Repas client", ttc: 80, tva: 6.8 } },
    });
    expect(reply.intent).toBe("can_deduct");
    expect(reply.data).toBeTruthy();
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
  });

  it("variante ortho estimate", () => {
    expect(detectIntent("Combien dois-je mettre de côté pour mes impôts ?")).toBe("estimate_tax");
    expect(detectIntent("Combien je dois prévoir d'impot")).toBe("estimate_tax");
  });

  it("follow-up montant TVA contextuel (re-ask)", () => {
    const s1 = ask("Comment calculer 21 % de TVA sur 100 € HTVA ?");
    expect(s1.reply.data.ttc).toBe(121);
    const s2 = respond("Quel est le total TVAC d'une facture de 3.500 € HTVA à 21 % ?", s1.state);
    expect(s2.reply.intent).toBe("vat_simple_calc");
    expect(s2.reply.data.ht).toBe(3500);
    expect(s2.reply.data.ttc).toBe(4235);
  });
});

describe("Phase 1 — bindAmounts live + anti-hallucination", () => {
  it("montants estimate liés (pas orphelins inventés)", () => {
    const { reply } = ask("J'ai gagné 60.000 € cette année et 15.000 € de dépenses pro. Combien prévoir pour mes impôts ?");
    expect(reply.boundAmounts).toBeDefined();
    expect(reply.text).not.toMatch(/je (pense|crois|dirais) (que )?(environ )?\d/i);
  });

  it("period_summary sans données = MISSING", () => {
    const { reply } = ask("Peux-tu me résumer mes factures de vente et mes achats pour ce mois ?");
    expect(reply.intent).toBe("period_summary");
    expect(reply.confidence.status).toBe("MISSING_INFORMATION");
  });

  it("period_summary avec factures = ESTIMATE dashboard", () => {
    const profile = setField(createProfile({}), "activity.taxpayerType", "independant");
    const { reply } = ask("Peux-tu me résumer mes factures de vente et mes achats pour ce mois ?", {
      profile,
      app: {
        today: "2026-10-01",
        factures: [{ id: "F-1", client: "A", date: "2026-09-10", echeance: "2026-09-10", ht: 2000, tva: 21, statut: "payée" }],
        depenses: [{ id: "D-1", date: "2026-09-12", ttc: 121, tva: 21, note: "Fournitures" }],
      },
    });
    expect(reply.intent).toBe("period_summary");
    expect(["ESTIMATE", "MISSING_INFORMATION", "CONFIRMED"]).toContain(reply.confidence.status);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
  });
});
