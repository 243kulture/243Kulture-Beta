// @ts-check
/**
 * A2 — Runtime agent lecture seule (déterministe, pas de LLM externe).
 * Modes : DETERMINISTIC_ONLY | AGENT_READ_ONLY | FALLBACK_INTENT.
 * Orchestration allowlist A1 → moteurs existants → binder A3.
 * Aucune écriture workspace / journal auto / OCR commit / paiement.
 */
import { respond, createChatState } from "./chatbot.js";
import { runSecuredTool, SECURED_TOOL_NAMES } from "./securedTools.js";
import { bindAmounts, engineRunsFromResult, assertHonestPhase } from "./amountBinder.js";
import { deriveActionPhase } from "./actionPhases.js";
import { sanitize } from "./sanitizer.js";
import {
  H5_DECISION,
  PRODUCT_AGENT_MODE,
  PRODUCT_LLM_ENABLED,
  resolveLlmEnabled,
} from "./productFlags.js";

/** @typedef {"DETERMINISTIC_ONLY"|"AGENT_READ_ONLY"|"FALLBACK_INTENT"} AgentMode */

export const AGENT_MODES = /** @type {const} */ ({
  DETERMINISTIC_ONLY: "DETERMINISTIC_ONLY",
  AGENT_READ_ONLY: "AGENT_READ_ONLY",
  FALLBACK_INTENT: "FALLBACK_INTENT",
});

/** Max tool calls / tour (A2). */
export const MAX_TOOL_CALLS_PER_TURN = 5;

export { H5_DECISION, PRODUCT_AGENT_MODE, PRODUCT_LLM_ENABLED };

/**
 * @typedef {Object} AgentRuntimeConfig
 * @property {AgentMode} [mode]
 * @property {boolean} [readOnly]
 * @property {number} [maxToolCalls]
 * @property {boolean} [llmEnabled]  Ignoré — H5 déterministe force false
 * @property {(reason: string) => void} [onFallback]
 */

/**
 * @param {Partial<AgentRuntimeConfig>} [init]
 * @returns {Required<AgentRuntimeConfig> & { consecutiveFailures: number }}
 */
export function createAgentRuntime(init = {}) {
  return {
    mode: init.mode || AGENT_MODES[PRODUCT_AGENT_MODE] || AGENT_MODES.DETERMINISTIC_ONLY,
    readOnly: init.readOnly !== false,
    maxToolCalls: init.maxToolCalls ?? MAX_TOOL_CALLS_PER_TURN,
    // H5 GO déterministe : resolveLlmEnabled ignore toute demande true
    llmEnabled: resolveLlmEnabled(init.llmEnabled),
    onFallback: init.onFallback || (() => {}),
    consecutiveFailures: 0,
  };
}

/**
 * Isolation stricte : le contexte demandé doit matcher state.userId.
 * @param {{ userId?: string|null }} state
 * @param {{ userId?: string|null }} context
 */
export function assertUserIsolation(state, context = {}) {
  const a = state?.userId || null;
  const b = context?.userId || null;
  if (a && b && a !== b) {
    return { ok: false, reason: "USER_ISOLATION" };
  }
  return { ok: true };
}

/**
 * Détecte un plan d'outils explicite « outil:nom » (déterministe — pas de NLU LLM).
 * @param {string} message
 * @returns {{ toolName: string, args: Record<string, any> }[]}
 */
export function planToolsDeterministic(message) {
  const m = String(message || "").trim().match(/^(?:outil|tool|\/tool)\s*[:\s]\s*([a-z0-9_]+)\b(.*)$/i);
  if (!m) return [];
  const toolName = m[1].toLowerCase();
  /** @type {Record<string, any>} */
  const args = {};
  const rest = (m[2] || "").trim();
  if (rest) {
    const inv = rest.match(/invoice[=:\s]+([A-Za-z0-9_.:-]+)/i);
    if (inv) args.invoiceId = inv[1];
    const year = rest.match(/taxYear[=:\s]+(\d{4})/i);
    if (year) args.taxYear = Number(year[1]);
    const eng = rest.match(/engineRunId[=:\s]+([A-Za-z0-9_.:-]+)/i);
    if (eng) args.engineRunId = eng[1];
    const st = rest.match(/status[=:\s]+([A-Z_]+)/i);
    if (st) args.status = st[1];
    const ch = rest.match(/channel[=:\s]+([a-z_]+)/i);
    if (ch) args.channel = ch[1];
    const lim = rest.match(/limit[=:\s]+(\d+)/i);
    if (lim) args.limit = Number(lim[1]);
  }
  if (toolName === "prepare_payment_reminder" && !args.channel) args.channel = "draft_only";
  return [{ toolName, args }];
}

/**
 * Simule une panne « LLM » pour tests de fallback (pas d'appel réseau).
 * @param {"timeout"|"invalid_json"|"quota"|"plan_gate"|"unreachable"} kind
 */
export function simulateAgentFailure(kind) {
  const map = {
    timeout: "LLM_TIMEOUT",
    invalid_json: "INVALID_TOOL_JSON",
    quota: "QUOTA_DENIED",
    plan_gate: "PLAN_NO_AGENT",
    unreachable: "VENDOR_UNREACHABLE",
  };
  return { ok: false, reason: map[kind] || "AGENT_ERROR", kind };
}

/**
 * Exécute 0..N tools allowlistés séquentiellement (lecture seule).
 * @param {{ toolName: string, args?: Record<string, any> }[]} plan
 * @param {any} state
 * @param {{ readOnly?: boolean, maxToolCalls?: number, context?: any }} opts
 */
export function executeReadOnlyToolPlan(plan, state, opts = {}) {
  const max = opts.maxToolCalls ?? MAX_TOOL_CALLS_PER_TURN;
  const results = [];
  const capped = (plan || []).slice(0, max);
  for (const step of capped) {
    const r = runSecuredTool(state, step.toolName, step.args || {}, {
      readOnly: opts.readOnly !== false,
      context: opts.context,
    });
    results.push(r);
    if (r.status === "DENIED" || r.status === "BLOCKED" || r.status === "ERROR") {
      break; // stop escalation
    }
  }
  return results;
}

/**
 * Fallback intent = chemin chatbot actuel (respond).
 * @param {string} message
 * @param {any} state
 */
export function fallbackIntent(message, state) {
  return respond(message, state || createChatState());
}

/**
 * Tour agent lecture seule.
 * @param {string} message
 * @param {any} state
 * @param {ReturnType<typeof createAgentRuntime>} [runtime]
 * @param {{
 *   context?: { userId?: string|null, entityId?: string|null, requestId?: string, planId?: string },
 *   forceFailure?: ReturnType<typeof simulateAgentFailure> | null,
 *   toolPlan?: { toolName: string, args?: Record<string, any> }[] | null,
 * }} [opts]
 */
export function runAgentTurn(message, state, runtime, opts = {}) {
  const rt = runtime || createAgentRuntime();
  const context = {
    userId: opts.context?.userId ?? state?.userId ?? null,
    entityId: opts.context?.entityId ?? null,
    requestId: opts.context?.requestId ?? `agent-${Date.now()}`,
    planId: opts.context?.planId ?? state?.plan ?? "essentiel",
  };

  const isolation = assertUserIsolation(state, context);
  if (!isolation.ok) {
    return {
      mode: rt.mode,
      fallback: false,
      reply: {
        text: sanitize("Accès refusé — isolation utilisateur. Aucune donnée d'un autre dossier n'est exposée."),
        intent: "secured_tool",
        data: null,
        confidence: { status: "BLOCKED", message: "Isolation", reasons: [] },
        questions: [],
        pendingAction: null,
        blocked: true,
        phase: /** @type {const} */ ("blocked"),
        actions: [],
        boundAmounts: [],
        rejectedOrphans: [],
        engineRunIds: [],
      },
      state,
      toolResults: [],
      error: isolation.reason,
    };
  }

  // A0 déterministe : AGENT_READ_ONLY sans LLM ⇒ même chemin que DETERMINISTIC_ONLY
  // (sélection d'outils via parse explicite ou fallback intent).
  let mode = rt.mode;
  let fallback = false;
  /** @type {any} */
  let error = null;

  if (opts.forceFailure) {
    fallback = true;
    mode = AGENT_MODES.FALLBACK_INTENT;
    error = opts.forceFailure;
    rt.onFallback(opts.forceFailure.reason);
    rt.consecutiveFailures += 1;
  } else if (rt.llmEnabled) {
    // Réservé A0 LLM — non activé. Toute tentative ⇒ fallback.
    fallback = true;
    mode = AGENT_MODES.FALLBACK_INTENT;
    error = { reason: "LLM_DISABLED_DETERMINISTIC_ONLY" };
    rt.onFallback(error.reason);
  } else if (mode === AGENT_MODES.AGENT_READ_ONLY && !rt.llmEnabled) {
    // Pas de vendor : dégrade en DETERMINISTIC_ONLY sans erreur opaque.
    mode = AGENT_MODES.DETERMINISTIC_ONLY;
  }

  const planned =
    opts.toolPlan ||
    (fallback ? [] : planToolsDeterministic(message));

  /** @type {any[]} */
  let toolResults = [];
  /** @type {{ reply: any, state: any }} */
  let outcome;

  if (!fallback && planned.length > 0) {
    toolResults = executeReadOnlyToolPlan(planned, state, {
      readOnly: rt.readOnly,
      maxToolCalls: rt.maxToolCalls,
      context,
    });
    const first = toolResults[0];
    const denied = first?.status === "DENIED" || first?.status === "BLOCKED";
    outcome = {
      reply: {
        text: denied
          ? `Outil refusé (${first.deniedReason || first.blockedReason || first.reason}). Allowlist : ${SECURED_TOOL_NAMES.join(", ")}.`
          : `Outil « ${first.toolName} » · ${first.status}${first.limits ? `\nLimite : ${first.limits}` : ""}\n${JSON.stringify(first.result || first.data || {}, null, 0).slice(0, 800)}`,
        intent: "secured_tool",
        data: first,
        confidence: {
          status: first?.confidence || (denied ? "BLOCKED" : "ESTIMATE"),
          message: denied ? "Outil non autorisé" : "Résultat outil contrôlé",
          reasons: [],
        },
        questions: [],
        pendingAction: null,
        blocked: denied,
        phase: denied ? "blocked" : first?.phase || "estimation",
        actions: [],
      },
      state,
    };
  } else {
    // Chemin intent déterministe (parité chiffres avec respond actuel)
    try {
      outcome = fallbackIntent(message, state);
      if (fallback) {
        mode = AGENT_MODES.FALLBACK_INTENT;
      }
      rt.consecutiveFailures = 0;
    } catch (e) {
      fallback = true;
      mode = AGENT_MODES.FALLBACK_INTENT;
      error = { reason: "RESPOND_THROW", detail: String(e && /** @type {any} */ (e).message || e) };
      rt.onFallback(error.reason);
      outcome = {
        reply: {
          text: sanitize("Je n'ai pas pu traiter la demande. Reformule ou réessaie — aucun montant inventé."),
          intent: "help",
          data: null,
          confidence: { status: "MISSING_INFORMATION", message: "Fallback", reasons: [] },
          questions: [],
          pendingAction: null,
          blocked: false,
          phase: "blocked",
          actions: [],
        },
        state,
      };
    }
  }

  const reply = outcome.reply;
  const engineRuns = [];
  if (outcome.state?.last?.traceId || outcome.state?.last?.result) {
    engineRuns.push(...engineRunsFromResult(outcome.state.last));
  }
  if (reply?.data?.traceId || (reply?.data && reply.intent !== "secured_tool" && typeof reply.data === "object")) {
    // When last is set we already extracted; also pull from tool engineRunId amounts if present
  }
  for (const tr of toolResults) {
    if (tr.engineRunId && tr.result && typeof tr.result === "object") {
      engineRuns.push(
        ...engineRunsFromResult({
          traceId: tr.engineRunId,
          confidence: { status: tr.confidence || "ESTIMATE" },
          result: tr.result,
        })
      );
    }
  }

  const phaseGuard = assertHonestPhase(reply.phase || deriveActionPhase(reply), {
    verified: !!reply.verifiedExecution,
  });
  if (!phaseGuard.ok) {
    reply.phase = phaseGuard.phase;
    reply.blocked = true;
    reply.text = sanitize("Phase exécutée refusée — confirmation vérifiée manquante. Aucun succès inventé.");
  }

  const bound = bindAmounts({
    draftText: reply.text || "",
    engineRuns,
    phase: reply.phase,
    verifiedExecution: !!reply.verifiedExecution,
  });

  reply.text = bound.safeText;
  reply.boundAmounts = bound.boundAmounts;
  reply.rejectedOrphans = bound.rejectedOrphans;
  reply.sanitizerFlags = bound.sanitizerFlags;
  reply.engineRunIds = [...new Set(bound.boundAmounts.map((b) => b.engineRunId).concat(engineRuns.map((r) => r.engineRunId)))];
  reply.agentMode = mode;
  reply.fallback = fallback;
  if (!reply.phase) reply.phase = deriveActionPhase(reply);

  return {
    mode,
    fallback,
    reply,
    state: outcome.state,
    toolResults,
    error,
    engineRuns,
  };
}

/**
 * Garantit qu'aucun egress vendor n'est tenté en mode déterministe.
 * @param {ReturnType<typeof createAgentRuntime>} runtime
 */
export function assertNoVendorEgress(runtime) {
  return runtime.llmEnabled !== true && runtime.mode !== undefined;
}
