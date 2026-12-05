import { describe, it, expect } from "vitest";
import { respond, createChatState, confirmAction, cancelAction } from "../chat/chatbot.js";
import { detectIntent } from "../chat/intent.js";
import {
  emptyMemory,
  mergeConfirmedFacts,
  memoryFactsForChat,
  memoryReconnectSummary,
  assertMemoryOwner,
  recordDecision,
  forgetFact,
  clearMemory,
  memoryFromRow,
  memoryToRow,
  applyChatTurnToMemory,
  recordCalculation,
  MEMORY_DISCLAIMER,
} from "../chat/assistantMemory.js";
import { deriveActionPhase, verifyExecutedAction, requiresExplicitConfirm } from "../chat/actionPhases.js";
import { runPremiumAutonomyScan } from "../chat/premiumAutonomy.js";
import { canUse } from "../premium.js";
import { createProfile, setField } from "../profile.js";
import { effectivePlan, effectivePlanWithServer, assistantAiProviderStatus } from "../../billing/planAccess.js";
import { STATUS } from "../core/confidence.js";

const FAKE_SUCCESS = /(rappel envoyé|d[ée]pos[ée]e? avec succ[èe]s|envoy[ée]e? (sur|via) (intervat|peppol)|paiement (r[ée]ussi|confirm[ée]))/i;

const userA = "user-a-test-uuid";
const userB = "user-b-test-uuid";

describe("§12 Assistant Premium — tests obligatoires 1–10", () => {
  // 1 + 2 — Isolation 2 users, no leak
  it("1–2 isolation mémoire : 2 users, refus cross-user, pas de leak", () => {
    const memA = mergeConfirmedFacts(emptyMemory(userA), userA, { "activity.taxpayerType": "independant" });
    const memB = emptyMemory(userB);
    expect(() => assertMemoryOwner(memA, userB)).toThrow(/MEMORY_ISOLATION/);
    expect(() => memoryFactsForChat(memA, userB)).toThrow(/MEMORY_ISOLATION/);
    expect(memoryFactsForChat(memA, userA)["activity.taxpayerType"]).toBe("independant");
    expect(Object.keys(memoryFactsForChat(memB, userB))).toHaveLength(0);
    expect(() => memoryFromRow({ user_id: userA, confirmed_facts: { x: 1 } }, userB)).toThrow(/MEMORY_ISOLATION/);
  });

  // 3 — Questions manquantes
  it("3 questions manquantes : MISSING_INFORMATION sans inventer montant", () => {
    const { reply } = respond("Quel est mon net disponible ?", createChatState({
      plan: "premium",
      profile: createProfile({ "activity.taxpayerType": "independant" }),
      primarySituation: "independant",
      modules: { selfEmployedTax: true },
      userId: userA,
    }));
    expect(reply.confidence.status).toBe("MISSING_INFORMATION");
    expect(reply.questions.length + (reply.actions?.length || 0)).toBeGreaterThan(0);
    expect(reply.text).not.toMatch(/\d[\d.]*\s*€/);
    expect(reply.phase).toBe("proposal");
  });

  // 4 — Moteurs sources
  it("4 moteurs = source : estimation + statut confiance officiel", () => {
    const { reply } = respond("J'ai gagné 50.000 € et 10.000 € de dépenses, combien d'impôt ?", createChatState({
      plan: "premium",
      profile: createProfile({ "activity.taxpayerType": "independant" }),
      userId: userA,
    }));
    expect(reply.intent).toBe("estimate_tax");
    expect(Object.values(STATUS)).toContain(reply.confidence.status);
    expect(reply.data).toBeTruthy();
    expect(reply.text).toMatch(/€/);
    expect(["estimation", "proposal"]).toContain(reply.phase);
  });

  // 5 — Contexte après reconnect
  it("5 contexte après reconnect : résumé mémoire sans invention", () => {
    let mem = mergeConfirmedFacts(emptyMemory(userA), userA, { "household.children": 2 });
    mem = recordDecision(mem, userA, { id: "d1", kind: "save_profile", label: "Enfants", verified: true });
    const summary = memoryReconnectSummary(mem, userA);
    expect(summary).toMatch(/fait/);
    expect(summary).toMatch(/d[ée]cision/);
    expect(summary).toContain(MEMORY_DISCLAIMER);
    expect(summary).not.toMatch(FAKE_SUCCESS);
    const empty = memoryReconnectSummary(emptyMemory(userA), userA);
    expect(empty).toMatch(/Aucune mémoire/);
  });

  it("5b work_state durable : pending/missing/calculs + refus EXECUTED inventé", () => {
    let mem = emptyMemory(userA);
    mem = applyChatTurnToMemory(mem, userA, {
      userMessage: "Combien d'impôt ?",
      reply: {
        intent: "estimate_tax",
        confidence: { status: "ESTIMATE" },
        questions: ["Quel est ton chiffre d'affaires ?"],
        phase: "estimation",
        data: { tax: 1200 },
        pendingAction: { id: "act-1", kind: "save_profile", label: "Sauver profil" },
      },
      chatState: { pending: [{ id: "act-1", kind: "save_profile", label: "Sauver profil" }] },
    });
    expect(mem.workState.missingInfo.length).toBe(1);
    expect(mem.workState.pendingTasks.some((t) => t.status === "pending")).toBe(true);
    expect(mem.workState.calculations[0].status).toBe("ESTIMATE");
    expect(mem.workState.calculations[0].executed).toBe(false);
    expect(() =>
      recordCalculation(mem, userA, { id: "x", label: "fake", status: "EXECUTED", executed: false })
    ).toThrow(/MEMORY_INTEGRITY|EXECUTED/);
    const row = memoryToRow(mem);
    expect(row.work_state.pendingTasks.length).toBeGreaterThan(0);
    const back = memoryFromRow(row, userA);
    const summary = memoryReconnectSummary(back, userA);
    expect(summary).toMatch(/Où tu en étais|tâche|info|estimation/i);
    expect(summary).not.toMatch(FAKE_SUCCESS);
  });

  // 6 — Pas de faux succès action
  it("6 pas de faux succès : confirm remind ≠ « Rappel envoyé »", () => {
    const factures = [{ id: "F-9", client: "Acme", statut: "en retard", ht: 100, tva: 21, date: "2026-09-01", echeance: "2026-09-15" }];
    const state0 = createChatState({
      plan: "premium",
      profile: createProfile({ "activity.taxpayerType": "independant" }),
      app: { factures, depenses: [], today: "2026-10-01" },
      userId: userA,
    });
    const { reply, state } = respond("Relance la facture en retard", state0);
    expect(reply.pendingAction?.kind).toBe("remind_invoice");
    expect(reply.phase).toBe("pending_confirmation");
    const r = confirmAction(state, reply.pendingAction.id);
    expect(r.text).not.toMatch(FAKE_SUCCESS);
    expect(r.text).not.toMatch(/rappel envoyé/i);
    expect(r.phase).not.toBe("executed_verified");
  });

  // 7 — Confirm sensible
  it("7 confirmation explicite requise pour actions sensibles", () => {
    expect(requiresExplicitConfirm("save_profile")).toBe(true);
    expect(requiresExplicitConfirm("remind_invoice")).toBe(true);
    expect(requiresExplicitConfirm("send_peppol")).toBe(true);
    expect(requiresExplicitConfirm("open_module")).toBe(false);
    const state = createChatState({ plan: "premium", pending: [] });
    const r = confirmAction(state, "missing");
    expect(r.action).toBeNull();
    expect(r.phase).toBe("blocked");
  });

  // 8 — Droits abonnement
  it("8 droits abonnement : autonomie Premium gate + plan serveur", () => {
    expect(canUse("essentiel", "assistant_premium")).toBe(false);
    expect(canUse("premium", "assistant_premium")).toBe(true);
    const scanFree = runPremiumAutonomyScan(createChatState({ plan: "essentiel", app: { factures: [], depenses: [] } }));
    expect(scanFree.premiumRequired).toBe(true);
    expect(effectivePlan({ plan: "premium", plan_source: "demo_toggle" })).toBe("essentiel");
    expect(effectivePlanWithServer({ plan: "premium", plan_source: "demo_toggle" }, { server: true, premium: false, plan: "essentiel" })).toBe("essentiel");
    expect(effectivePlanWithServer({ plan: "essentiel", plan_source: "default" }, { server: true, premium: true, plan: "premium" })).toBe("standard_plus");
    expect(effectivePlan({ plan: "premium", plan_source: "mollie" })).toBe("standard_plus");
    const ai = assistantAiProviderStatus();
    expect(ai.llmProvider).toBe(false);
    expect(ai.deterministicEngines).toBe(true);
  });

  // 9 — Uncertain → humain
  it("9 incertitude → ACCOUNTANT_REQUIRED / hors périmètre honnête", () => {
    const { reply } = respond("Peux-tu déposer ma déclaration Intervat pour moi ?", createChatState({ plan: "premium" }));
    expect(reply.outOfScope || reply.intent === "out_of_scope").toBe(true);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
    expect(reply.phase).toBe("out_of_scope");
  });

  // 10 — Langue supportée (FR)
  it("10 langue FR supportée : intents + réponses FR", () => {
    expect(detectIntent("Analyse mon dossier")).toBe("autonomy_scan");
    expect(detectIntent("Quelles informations manquent ?")).toBe("missing_info");
    const { reply } = respond("Quand est la prochaine échéance TVA ?", createChatState({
      plan: "premium",
      app: { today: "2026-10-01", factures: [], depenses: [] },
    }));
    expect(reply.intent).toBe("deadline");
    expect(reply.text).toMatch(/TVA|d[ée]claration/i);
    expect(reply.text).toMatch(/toi-même|Intervat/i);
  });
});

describe("§12 Assistant Premium — autonomie + phases + mémoire", () => {
  it("scan Premium avec données user → moteurs, pas d'invention réseau", () => {
    const factures = [
      { id: "F-1", client: "Client SA", date: "2026-09-10", echeance: "2026-09-10", ht: 2000, tva: 420, statut: "payée" },
      { id: "F-2", client: "Retard SPRL", date: "2026-08-01", echeance: "2026-08-15", ht: 500, tva: 105, statut: "en retard" },
    ];
    const depenses = [{ id: "D-1", marchand: "Bureau+", date: "2026-09-05", ttc: 121, tva: 21, tauxTva: 21, note: "fournitures" }];
    const { reply } = respond("Analyse mon dossier", createChatState({
      plan: "premium",
      profile: createProfile({ "activity.taxpayerType": "independant" }),
      app: { factures, depenses, today: "2026-10-01" },
      userId: userA,
    }));
    expect(reply.intent).toBe("autonomy_scan");
    expect(reply.premiumRequired).toBeFalsy();
    expect(reply.data?.lateCount).toBe(1);
    expect(reply.text).toMatch(/moteur|provision|échéance/i);
    expect(reply.text).not.toMatch(FAKE_SUCCESS);
    expect(reply.text).toMatch(/Intervat/);
  });

  it("save_profile confirmé → executed_verified + mémoire", () => {
    const profile = createProfile();
    const state0 = createChatState({ plan: "premium", profile, userId: userA, pending: [] });
    const { reply, state } = respond("Je suis marié", state0);
    expect(reply.pendingAction?.kind).toBe("save_profile");
    const nextProfile = Object.entries(reply.pendingAction.payload).reduce(
      (p, [k, v]) => setField(p, k, v, { source: "chat" }),
      state.profile
    );
    const r = confirmAction(state, reply.pendingAction.id, { workspaceAfter: { profile: nextProfile } });
    expect(r.verified).toBe(true);
    expect(r.phase).toBe("executed_verified");
    expect(r.text).not.toMatch(FAKE_SUCCESS);
  });

  it("verify remind après mutation workspace", () => {
    const action = { kind: "remind_invoice", payload: { id: "F-1" }, id: "a1", label: "relance" };
    const bad = verifyExecutedAction(action, { factures: [{ id: "F-1", statut: "en retard" }] });
    expect(bad.verified).toBe(false);
    const ok = verifyExecutedAction(action, { factures: [{ id: "F-1", statut: "relancée" }] });
    expect(ok.verified).toBe(true);
    expect(ok.detail).toMatch(/Aucun e-mail/);
  });

  it("mémoire : forget + clear + cancelAction", () => {
    let mem = mergeConfirmedFacts(emptyMemory(userA), userA, { "identity.commune": "Liège" });
    mem = forgetFact(mem, userA, "identity.commune");
    expect(mem.confirmedFacts["identity.commune"]).toBeUndefined();
    mem = clearMemory(mem, userA);
    expect(Object.keys(mem.confirmedFacts)).toHaveLength(0);
    const state = createChatState({ pending: [{ id: "x", kind: "save_profile", label: "x", payload: {} }] });
    const c = cancelAction(state, "x");
    expect(c.state.pending).toHaveLength(0);
  });

  it("deriveActionPhase couvre les cas", () => {
    expect(deriveActionPhase({ outOfScope: true })).toBe("out_of_scope");
    expect(deriveActionPhase({ pendingAction: { id: "1" } })).toBe("pending_confirmation");
    expect(deriveActionPhase({ confidence: { status: "ESTIMATE" } })).toBe("estimation");
    expect(deriveActionPhase({ blocked: true })).toBe("blocked");
  });

  it("Peppol send via chat → hors périmètre / BLOCKED sans faux succès", () => {
    const { reply } = respond("Envoie la facture sur Peppol réseau", createChatState({
      plan: "premium",
      app: { factures: [{ id: "F-1", statut: "à envoyer" }], depenses: [] },
    }));
    expect(reply.outOfScope || reply.blocked || /BLOCKED|hors p[ée]rim[èe]tre/i.test(reply.text)).toBeTruthy();
    expect(reply.phase === "out_of_scope" || reply.phase === "blocked").toBe(true);
    expect(reply.text).not.toMatch(/livr[ée]|transmis avec succ/i);
  });
});
