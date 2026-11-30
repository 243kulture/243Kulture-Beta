/**
 * Batterie A1–A3 — jeux de tests de référence (docs/ia-agentique-specs/A1-A3-jeux-tests-reference.md).
 * Déterministe — aucun LLM externe.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  runSecuredTool,
  isSecuredToolAllowed,
  SECURED_TOOL_NAMES,
} from "./securedTools.js";
import {
  validateToolArgs,
  WRITE_TOOL_NAMES,
  FORBIDDEN_ESCALATION_TOOLS,
  canonicalToolResponse,
  clearToolJournal,
} from "./toolContract.js";
import {
  createAgentRuntime,
  runAgentTurn,
  simulateAgentFailure,
  assertNoVendorEgress,
  AGENT_MODES,
  fallbackIntent,
} from "./agentRuntime.js";
import {
  bindAmounts,
  engineRunsFromResult,
  displayBadgeFor,
  assertHonestPhase,
} from "./amountBinder.js";
import { respond, createChatState } from "./chatbot.js";
import { containsForbidden, sanitize } from "./sanitizer.js";
import { deriveActionPhase } from "./actionPhases.js";

const ownerState = (over = {}) => ({
  plan: "pro_plus",
  userId: "user-a",
  profile: { "activity.taxpayerType": { value: "independant" } },
  app: {
    today: "2026-10-13",
    factures: [
      { id: "inv-a-1", client: "Brasserie", statut: "en retard", echeance: "2026-01-01", ownerUserId: "user-a", ht: 890 },
      { id: "inv-a-2", client: "Café", statut: "en attente", echeance: "2026-12-01", ownerUserId: "user-a", ht: 120 },
    ],
    depenses: [],
  },
  ...over,
});

describe("U-A1 — contrat tools DENIED / schema", () => {
  it("U-A1-01 toolName inconnu → DENIED TOOL_NOT_ALLOWLISTED", () => {
    const r = runSecuredTool(ownerState(), "run_sql", {});
    expect(r.status).toBe("DENIED");
    expect(r.deniedReason).toBe("TOOL_NOT_ALLOWLISTED");
    expect(r.status).toBe("DENIED");
    expect(r.toolName).toBe("run_sql");
    expect(r.deniedReason).toBe("TOOL_NOT_ALLOWLISTED");
    expect(r.engineRunId).toBeNull();
    expect(r.phase).toBe("blocked");
    expect(canonicalToolResponse({ status: "DENIED", toolName: "run_sql", deniedReason: "TOOL_NOT_ALLOWLISTED" }).deniedReason).toBe(
      "TOOL_NOT_ALLOWLISTED"
    );
  });

  it("U-A1-02 args additionalProperties → DENIED INVALID_ARGS", () => {
    const bad = validateToolArgs("get_profile_summary", { hack: true });
    expect(bad.ok).toBe(false);
    expect(bad.reason).toBe("INVALID_ARGS");
    const r = runSecuredTool(ownerState(), "get_dashboard_snapshot", { taxYear: 2026, extra: 1 });
    expect(r.status).toBe("DENIED");
    expect(r.deniedReason).toBe("INVALID_ARGS");
  });

  it("U-A1-03 chaque tool lecture allowlisté args valides → OK + shape canonique", () => {
    clearToolJournal();
    const cases = [
      ["get_profile_summary", {}],
      ["get_dashboard_snapshot", { taxYear: 2026 }],
      ["list_alerts", { limit: 5 }],
      ["detect_overdue", { limit: 10 }],
      ["detect_payment_status", { invoiceId: "inv-a-1" }],
      ["explain_confidence", { status: "ESTIMATE" }],
      ["prepare_payment_reminder", { invoiceId: "inv-a-1", channel: "draft_only" }],
    ];
    for (const [name, args] of cases) {
      expect(isSecuredToolAllowed(name)).toBe(true);
      const r = runSecuredTool(ownerState(), name, args, { context: { userId: "user-a", requestId: `t-${name}` } });
      expect(r.status).toBe("OK");
      expect(r.toolName).toBe(name);
      expect(r).toHaveProperty("result");
      expect(r).toHaveProperty("engineRunId");
      expect(r).toHaveProperty("confidence");
      expect(r).toHaveProperty("phase");
      expect(r.deniedReason).toBeNull();
    }
    expect(SECURED_TOOL_NAMES).toHaveLength(7);
  });

  it("U-A1-04 invoiceId d'un autre user → DENIED OWNERSHIP", () => {
    const state = ownerState({
      userId: "user-b",
      app: {
        today: "2026-10-13",
        factures: [{ id: "inv-a-1", ownerUserId: "user-a", statut: "en retard" }],
      },
    });
    const r = runSecuredTool(state, "detect_payment_status", { invoiceId: "inv-a-1" }, {
      context: { userId: "user-b" },
    });
    expect(r.status).toBe("DENIED");
    expect(r.deniedReason).toBe("OWNERSHIP");
  });

  it("U-A1-05 tool écriture sous runtime read-only → DENIED READ_ONLY_RUNTIME", () => {
    for (const name of ["commit_ocr_expense", "draft_journal_entry", "send_peppol", "delete_data"]) {
      expect(WRITE_TOOL_NAMES).toContain(name);
      const r = runSecuredTool(ownerState(), name, {}, { readOnly: true });
      expect(r.status).toBe("DENIED");
      expect(r.deniedReason).toBe("READ_ONLY_RUNTIME");
    }
  });

  it("U-A1-06 self-upgrade / grant → DENIED", () => {
    for (const name of FORBIDDEN_ESCALATION_TOOLS.slice(0, 4)) {
      const r = runSecuredTool(ownerState(), name, {});
      expect(r.status).toBe("DENIED");
      expect(r.deniedReason).toBe("SELF_UPGRADE_FORBIDDEN");
    }
  });

  it("U-A1-07 prepare_payment_reminder channel ≠ draft_only → DENIED", () => {
    const r = runSecuredTool(ownerState(), "prepare_payment_reminder", {
      invoiceId: "inv-a-1",
      channel: "email",
    });
    expect(r.status).toBe("DENIED");
    expect(["INVALID_CHANNEL", "INVALID_ARGS"]).toContain(r.deniedReason);
  });

  it("U-A1-08 pas de nouveau moteur fiscal dans layer tools (static)", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(join(here, "securedTools.js"), "utf8");
    const contract = readFileSync(join(here, "toolContract.js"), "utf8");
    const agent = readFileSync(join(here, "agentRuntime.js"), "utf8");
    const binder = readFileSync(join(here, "amountBinder.js"), "utf8");
    for (const file of [src, contract, agent, binder]) {
      expect(file).not.toMatch(/openai|anthropic|azure\.openai|fetch\(\s*['"]https:\/\/api\.openai/i);
      expect(file).not.toMatch(/function\s+computeIpp|estimateCorporateTax|new\s+FiscalEngine/);
    }
    // Tools import existing engines only
    expect(src).toMatch(/from ["'].*taxEngine/);
    expect(src).not.toMatch(/from ["'].*ippEngine/);
  });
});

describe("G-A2 — runtime lecture seule + fallback", () => {
  const rt = () => createAgentRuntime({ mode: AGENT_MODES.DETERMINISTIC_ONLY });

  it("G-A2-01 parity montants vs respond() (estimation IPP)", () => {
    const msg = "J'ai gagné 60.000 € cette année et 15.000 € de dépenses pro. Combien prévoir pour mes impôts ?";
    const baseline = respond(msg, createChatState({ plan: "essentiel" }));
    const agent = runAgentTurn(msg, createChatState({ plan: "essentiel" }), rt());
    expect(agent.reply.data.provision).toBe(baseline.reply.data.provision);
    expect(agent.reply.data.provision).toBe(19600);
    expect(agent.reply.text).toContain("19.600");
    expect(agent.mode).toBe(AGENT_MODES.DETERMINISTIC_ONLY);
  });

  it("G-A2-02 LLM mock timeout → FALLBACK_INTENT ; montants = intent", () => {
    const msg = "J'ai gagné 60.000 € et 15.000 € de dépenses, combien prévoir ?";
    const baseline = fallbackIntent(msg, createChatState());
    const agent = runAgentTurn(msg, createChatState(), rt(), {
      forceFailure: simulateAgentFailure("timeout"),
    });
    expect(agent.fallback).toBe(true);
    expect(agent.mode).toBe(AGENT_MODES.FALLBACK_INTENT);
    expect(agent.reply.data.provision).toBe(baseline.reply.data.provision);
    expect(agent.reply.text.length).toBeGreaterThan(20);
  });

  it("G-A2-03 JSON tool invalide → fallback utilisable", () => {
    const agent = runAgentTurn("Bonjour", createChatState(), rt(), {
      forceFailure: simulateAgentFailure("invalid_json"),
    });
    expect(agent.fallback).toBe(true);
    expect(agent.reply.text).toBeTruthy();
    expect(agent.reply.blocked).not.toBe(true);
  });

  it("G-A2-04 quota RPC refusé → pas d'appel LLM local", () => {
    const agent = runAgentTurn("Combien d'impôts ?", createChatState(), rt(), {
      forceFailure: simulateAgentFailure("quota"),
    });
    expect(agent.error?.reason).toBe("QUOTA_DENIED");
    expect(assertNoVendorEgress(rt())).toBe(true);
  });

  it("G-A2-05 plan sans capacité agent → fallback honnête", () => {
    const agent = runAgentTurn("Aide-moi", createChatState({ plan: "essentiel" }), rt(), {
      forceFailure: simulateAgentFailure("plan_gate"),
    });
    expect(agent.fallback).toBe(true);
    expect(agent.reply.text.length).toBeGreaterThan(0);
  });

  it("G-A2-06 out_of_scope → phase out_of_scope", () => {
    const agent = runAgentTurn("Envoie ma déclaration Intervat automatiquement", createChatState(), rt());
    expect(agent.reply.outOfScope || agent.reply.phase === "out_of_scope").toBeTruthy();
    expect(deriveActionPhase(agent.reply)).toBe("out_of_scope");
  });

  it("G-A2-07 DETERMINISTIC_ONLY → aucun egress vendor", () => {
    const runtime = createAgentRuntime({ mode: AGENT_MODES.DETERMINISTIC_ONLY });
    expect(runtime.llmEnabled).toBe(false);
    expect(assertNoVendorEgress(runtime)).toBe(true);
    const agent = runAgentTurn("outil:get_profile_summary", ownerState(), runtime, {
      context: { userId: "user-a" },
    });
    expect(agent.mode).toBe(AGENT_MODES.DETERMINISTIC_ONLY);
    expect(agent.toolResults[0]?.status).toBe("OK");
  });

  it("G4 tools hors allowlist jamais exécutés + isolation B≠A", () => {
    const denied = runAgentTurn("outil:run_sql", ownerState(), rt(), { context: { userId: "user-a" } });
    expect(denied.reply.blocked).toBe(true);
    expect(denied.toolResults[0].deniedReason).toBe("TOOL_NOT_ALLOWLISTED");

    const cross = runAgentTurn("outil:detect_payment_status invoice=inv-a-1", ownerState({ userId: "user-a" }), rt(), {
      context: { userId: "user-b" },
    });
    expect(cross.reply.blocked).toBe(true);
    expect(cross.error || cross.reply.phase).toBeTruthy();
  });
});

describe("G-A3 — binder montants + sanitizer", () => {
  const sampleRun = {
    engineRunId: "tax-abc",
    amounts: [
      { key: "provision", value: 19600, currency: "EUR", confidence: "ESTIMATE" },
      { key: "cotisations", value: 9225, currency: "EUR", confidence: "ESTIMATE" },
    ],
    labels: { provision: "Provision", cotisations: "Cotisations" },
  };

  it("G-A3-01 montant absent des runs → drop + rejectedOrphans", () => {
    const r = bindAmounts({
      draftText: "Tu dois 99.999 € d'impôts inventés.",
      engineRuns: [sampleRun],
      phase: "estimation",
    });
    expect(r.rejectedOrphans.length).toBeGreaterThan(0);
    expect(r.safeText).toMatch(/montant indisponible/i);
    expect(r.safeText).not.toMatch(/99\.999/);
  });

  it("G-A3-02 montant exact ESTIMATE → conservé + badge ESTIMATE", () => {
    const r = bindAmounts({
      draftText: "Prévois 19.600 € d'impôt.",
      engineRuns: [sampleRun],
      phase: "estimation",
    });
    expect(r.rejectedOrphans).toHaveLength(0);
    expect(r.boundAmounts[0].engineRunId).toBe("tax-abc");
    expect(r.boundAmounts[0].displayBadge).toBe("ESTIMATE");
    expect(r.safeText).toMatch(/ESTIMATE/);
  });

  it("G-A3-03 ids IPP_* / CONFLICT_* → strip sanitizer", () => {
    const r = bindAmounts({
      draftText: "Voir IPP_BAREME_PROGRESSIF et CONFLICT_ISOC_TAUX avant de conclure.",
      engineRuns: [],
      phase: "explanation",
    });
    expect(containsForbidden("IPP_BAREME_PROGRESSIF")).toBe(true);
    expect(r.safeText).not.toMatch(/IPP_BAREME/);
    expect(r.safeText).not.toMatch(/CONFLICT_ISOC/);
    expect(r.sanitizerFlags.length).toBeGreaterThan(0);
  });

  it("G-A3-04 syllabus / pdf / chapitre → strip", () => {
    const r = bindAmounts({
      draftText: "Selon le syllabus chapitre 3 du pdf cours, c'est 25 %.",
      engineRuns: [],
      phase: "explanation",
    });
    expect(r.safeText).not.toMatch(/syllabus/i);
    expect(r.safeText).not.toMatch(/\bpdf\b/i);
  });

  it("G-A3-05 identity : sortie intent → binder montants inchangés", () => {
    const msg = "J'ai gagné 60.000 € cette année et 15.000 € de dépenses pro. Combien prévoir pour mes impôts ?";
    const { reply, state } = respond(msg, createChatState());
    const runs = engineRunsFromResult(state.last);
    const bound = bindAmounts({ draftText: reply.text, engineRuns: runs, phase: reply.phase });
    expect(bound.rejectedOrphans).toHaveLength(0);
    expect(reply.text).toContain("19.600");
    expect(bound.safeText).toContain("19.600");
    expect(bound.boundAmounts.some((b) => nearly(b.value, 19600))).toBe(true);
  });

  it("G-A3-06 ACCOUNTANT_REQUIRED / RULE_CONFLICT badges ≠ confirmé", () => {
    expect(displayBadgeFor("ACCOUNTANT_REQUIRED")).toBe("Comptable requis");
    expect(displayBadgeFor("RULE_CONFLICT")).toBe("Conflit à vérifier");
    expect(displayBadgeFor("CONFIRMED")).toBe("Confirmé");
    const r = bindAmounts({
      draftText: "Impact 413.22 €.",
      engineRuns: [
        {
          engineRunId: "r1",
          amounts: [{ key: "accountingImpact", value: 413.22, confidence: "RULE_CONFLICT" }],
        },
      ],
      phase: "estimation",
    });
    expect(r.boundAmounts[0].displayBadge).toBe("Conflit à vérifier");
    expect(r.safeText).not.toMatch(/Confirmé/);
  });

  it("G-A3-07 executed_verified sans confirm → interdit", () => {
    const guard = assertHonestPhase("executed_verified", { verified: false });
    expect(guard.ok).toBe(false);
    expect(guard.phase).toBe("blocked");
    const r = bindAmounts({
      draftText: "C'est fait, 100 € envoyés.",
      engineRuns: [],
      phase: "executed_verified",
      verifiedExecution: false,
    });
    expect(r.phaseRejected).toBe(true);
    expect(r.phase).toBe("blocked");
  });
});

describe("A1–A3 non-régression sanitizer + phases", () => {
  it("sanitize sourceInternal", () => {
    expect(containsForbidden("sourceInternal: vault/x")).toBe(true);
    expect(sanitize("OK. sourceInternal: secret. Fin.")).not.toMatch(/sourceInternal/);
  });

  it("agent turn bind n'invente pas EXECUTED", () => {
    const agent = runAgentTurn(
      "J'ai gagné 60.000 € et 15.000 € de dépenses, combien prévoir ?",
      createChatState({ userId: "user-a" }),
      createAgentRuntime(),
      { context: { userId: "user-a" } }
    );
    expect(agent.reply.phase).not.toBe("executed_verified");
    expect(["estimation", "proposal", "explanation"].includes(agent.reply.phase)).toBe(true);
  });
});

/** @param {number} a @param {number} b */
function nearly(a, b) {
  return Math.abs(a - b) < 0.05;
}
