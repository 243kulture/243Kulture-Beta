import { describe, it, expect } from "vitest";
import { respond, createChatState, confirmAction, cancelAction } from "../chat/chatbot.js";
import { detectIntent, extractAmounts, extractFacts, parseAmount } from "../chat/intent.js";
import { sanitize, containsForbidden } from "../chat/sanitizer.js";
import { KNOWLEDGE_BASE } from "../kb/index.js";

const ask = (msg, init = {}) => respond(msg, createChatState(init));

describe("Compréhension", () => {
  it.each([["60.000", 60000], ["60 000", 60000], ["1.500,50", 1500.5], ["60", 60], ["12,5", 12.5]])("montant %s", (raw, n) => expect(parseAmount(raw)).toBe(n));
  it("60k", () => expect(parseAmount("60", "k")).toBe(60000));
  it("rôles des montants", () => {
    const a = extractAmounts("J'ai gagné 60.000 € cette année et 15.000 € de dépenses pro");
    expect(a.map((x) => [x.role, x.value])).toEqual([["revenue", 60000], ["expenses", 15000]]);
  });
  it("faits du profil", () => {
    expect(extractFacts("Je suis mariée, j'ai deux enfants et je suis salariée")).toEqual({ "household.status": "marie", "household.children": 2, "activity.taxpayerType": "salarie" });
    expect(extractFacts("J'habite à Liège")).toEqual({ "identity.commune": "Liège" });
  });
  it.each([
    ["Combien prévoir pour mes impôts ?", "estimate_tax"],
    ["Est-ce que je peux déduire cette facture ?", "can_deduct"],
    ["Et si j'achète un ordinateur à 1.500 € ?", "simulate"],
    ["J'achète un ordinateur 1.500 €", "classify_purchase"],
    ["Où en est ma TVA ?", "vat_status"],
    ["Pourquoi ce montant ?", "explain"],
    ["Relance la facture de Brasserie", "action_invoice"],
    ["Bonjour", "help"],
  ])("« %s » → %s", (m, i) => expect(detectIntent(m)).toBe(i));
});

describe("Critère de réussite 1 — « 60.000 € et 15.000 € de dépenses, combien prévoir ? »", () => {
  const { reply, state } = ask("J'ai gagné 60.000 € cette année et 15.000 € de dépenses pro. Combien prévoir pour mes impôts ?");
  it("le moteur calcule, le chat explique", () => {
    expect(reply.intent).toBe("estimate_tax");
    expect(reply.data.provision).toBe(19600);
    expect(reply.text).toContain("19.600 €");
    expect(reply.text).toContain("10.365,36 €");
    expect(reply.text).toContain("9.225 €");
  });
  it("statut et questions", () => {
    expect(reply.confidence.status).toBe("MISSING_INFORMATION");
    expect(reply.text).toContain("Il manque une information.");
    expect(reply.questions.length).toBeGreaterThan(0);
  });
  it("« Pourquoi ? » détaille les étapes du moteur", () => {
    const why = respond("Pourquoi ?", state).reply;
    expect(why.text).toContain("Impôt de base : 12.329,75 €");
  });
  it("simulation Premium à partir de l'estimation", () => {
    const sim = respond("Et si j'achète un ordinateur à 1.500 € ?", { ...state, plan: "premium" }).reply;
    expect(sim.data.accountingImpact).toBe(-413.22);
    expect(sim.data.vatImpact).toBe(-260.33);
    expect(sim.data).toHaveProperty("cashImpact");
    expect(sim.data).toHaveProperty("assumptions");
  });
  it("simulation réservée à Premium", () => {
    expect(respond("Et si j'achète un ordinateur à 1.500 € ?", state).reply.premiumRequired).toBe(true);
  });
});

describe("Critère de réussite 2 — « Est-ce que je peux déduire cette facture ? »", () => {
  it("sans document : demande la facture", () => {
    const r = ask("Est-ce que je peux déduire cette facture ?").reply;
    expect(r.confidence.status).toBe("MISSING_INFORMATION");
    expect(r.questions).toHaveLength(1);
  });
  it("avec le document scanné", () => {
    const r = ask("Est-ce que je peux déduire cette facture ?", { app: { currentDocument: { marchand: "Le Pain Quotidien", note: "Repas client", ttc: 32.5, tva: 2.76 } } }).reply;
    expect(r.data.verdict).toBe("partiel");
    expect(r.text).toMatch(/69 %/);
  });
  it("frais de véhicule : Jovatax ne confirme pas seul", () => {
    const r = ask("Est-ce que je peux déduire cette facture ?", { app: { currentDocument: { marchand: "TotalEnergies", note: "Carburant", ttc: 78.4, tva: 13.61, deduct: 0.75 } } }).reply;
    expect(r.confidence.status).toBe("RULE_CONFLICT");
    expect(r.text).toContain("Jovatax ne peut pas confirmer ce traitement automatiquement.");
  });
});

describe("ANALYSE → PROPOSITION → CONFIRMATION → ACTION", () => {
  it("un fait du profil n'est enregistré qu'après confirmation", () => {
    const { reply, state } = ask("Je suis marié avec 2 enfants");
    expect(reply.pendingAction.kind).toBe("save_profile");
    expect(state.profile["household.status"]).toBeUndefined();
    const done = confirmAction(state, reply.pendingAction.id);
    expect(done.state.profile["household.status"].value).toBe("marie");
    expect(done.state.profile["household.children"]).toMatchObject({ value: 2, source: "chat" });
  });
  it("relance proposée, exécutée seulement si confirmée", () => {
    const init = { app: { factures: [{ id: "F-016", client: "Brasserie De Kroon", ht: 890, statut: "en retard" }], today: "2026-09-30" } };
    const { reply, state } = ask("Relance la facture de Brasserie", init);
    expect(reply.pendingAction).toMatchObject({ kind: "remind_invoice", payload: { id: "F-016" } });
    expect(cancelAction(state, reply.pendingAction.id).state.pending).toHaveLength(0);
    expect(confirmAction(state, reply.pendingAction.id).action.payload.id).toBe("F-016");
  });
  it("action inconnue : rien", () => expect(confirmAction(createChatState(), "x").action).toBeNull());
});

describe("Aucune référence interne visible", () => {
  it("le filtre retire les phrases interdites", () => {
    expect(sanitize("Impôt : 100 €. Selon le cours, c'est 25 %. Source : syllabus p. 3.")).toBe("Impôt : 100 €.");
    expect(containsForbidden("Voir IPP_BAREME_PROGRESSIF")).toBe(true);
    expect(containsForbidden("Prévois 1.634 € par mois.")).toBe(false);
    expect(containsForbidden("SPF_PENSION_DECLARATION")).toBe(true);
    expect(containsForbidden("media/jovatax-pension-foreign-sources")).toBe(true);
  });
  it("les énoncés de règles montrés à l'utilisateur sont propres", () => {
    expect(KNOWLEDGE_BASE.filter((r) => containsForbidden(r.rule)).map((r) => r.id)).toEqual([]);
  });
  it.each([
    "J'ai gagné 60.000 € et 15.000 € de dépenses, combien prévoir ?",
    "Pourquoi ?",
    "Est-ce que je peux déduire un resto de 80 € ?",
    "Où en est ma TVA ?",
    "Quand est la prochaine échéance ?",
    "J'achète un ordinateur 1.500 €",
    "Bonjour",
  ])("réponse propre : %s", (m) => {
    const { reply } = ask(m, { plan: "premium" });
    expect(containsForbidden(reply.text)).toBe(false);
    reply.questions.forEach((q) => expect(containsForbidden(q)).toBe(false));
  });
});
