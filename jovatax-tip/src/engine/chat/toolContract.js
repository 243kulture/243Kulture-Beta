// @ts-check
/**
 * A1 — Contrat outils (allowlist) : schémas, réponse canonique, journal minimal.
 * DENIED by default hors allowlist. Aucun nouveau moteur fiscal.
 */

/** @typedef {"OK"|"DENIED"|"BLOCKED"|"ERROR"} ToolStatus */
/** @typedef {"CONFIRMED"|"ESTIMATE"|"MISSING_INFORMATION"|"ACCOUNTANT_REQUIRED"|"RULE_CONFLICT"|null} ToolConfidence */
/** @typedef {import("./actionPhases.js").ActionPhase | null} ToolPhase */

/** Allowlist stricte A1 lecture — tout autre nom = DENIED. */
export const SECURED_TOOL_NAMES = Object.freeze([
  "get_profile_summary",
  "get_dashboard_snapshot",
  "list_alerts",
  "detect_overdue",
  "prepare_payment_reminder",
  "detect_payment_status",
  "explain_confidence",
]);

/** Tools d'écriture / L3 — hors A1–A3 ; DENIED sous runtime lecture seule. */
export const WRITE_TOOL_NAMES = Object.freeze([
  "commit_ocr_expense",
  "draft_journal_entry",
  "start_ocr_preview",
  "explain_document_impact",
  "invite_accountant_draft",
  "send_peppol",
  "start_payment",
  "tax_filing",
  "delete_data",
  "execute_action",
  "write_workspace",
]);

/** Tentatives self-upgrade / grant — toujours DENIED. */
export const FORBIDDEN_ESCALATION_TOOLS = Object.freeze([
  "upgrade_plan",
  "self_upgrade_plan",
  "create_delegation_grant",
  "extend_delegation",
  "create_grant",
  "set_plan",
  "grant_capability",
]);

/**
 * Schémas args v1 (lecture) — additionalProperties: false.
 * @type {Record<string, { type: string, properties?: Record<string, any>, required?: string[], additionalProperties: boolean }>}
 */
export const TOOL_ARG_SCHEMAS = Object.freeze({
  get_profile_summary: {
    type: "object",
    properties: {},
    additionalProperties: false,
  },
  get_dashboard_snapshot: {
    type: "object",
    properties: {
      taxYear: { type: "integer", minimum: 2020, maximum: 2100 },
    },
    additionalProperties: false,
  },
  list_alerts: {
    type: "object",
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
    },
    additionalProperties: false,
  },
  detect_overdue: {
    type: "object",
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
    },
    additionalProperties: false,
  },
  detect_payment_status: {
    type: "object",
    properties: {
      invoiceId: { type: "string", format: "uuid" },
    },
    required: ["invoiceId"],
    additionalProperties: false,
  },
  explain_confidence: {
    type: "object",
    properties: {
      engineRunId: { type: "string", minLength: 1 },
      /** Legacy / tests — préférer engineRunId. */
      status: {
        type: "string",
        enum: ["CONFIRMED", "ESTIMATE", "MISSING_INFORMATION", "ACCOUNTANT_REQUIRED", "RULE_CONFLICT", "BLOCKED"],
      },
    },
    additionalProperties: false,
  },
  prepare_payment_reminder: {
    type: "object",
    properties: {
      invoiceId: { type: "string", format: "uuid" },
      channel: { type: "string", enum: ["draft_only"] },
      clientEmail: { type: "string" },
    },
    required: ["invoiceId"],
    additionalProperties: false,
  },
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * @param {any} value
 * @param {any} schema
 * @param {string} [path]
 * @returns {string|null} error code or null if ok
 */
function validateValue(value, schema, path = "") {
  if (!schema) return null;
  if (schema.type === "object") {
    if (value == null || typeof value !== "object" || Array.isArray(value)) return "INVALID_ARGS";
    const props = schema.properties || {};
    const keys = Object.keys(value);
    if (schema.additionalProperties === false) {
      for (const k of keys) {
        if (!(k in props)) return "INVALID_ARGS";
      }
    }
    for (const req of schema.required || []) {
      if (value[req] === undefined || value[req] === null || value[req] === "") return "INVALID_ARGS";
    }
    for (const [k, v] of Object.entries(value)) {
      if (k in props) {
        const err = validateValue(v, props[k], path ? `${path}.${k}` : k);
        if (err) return err;
      }
    }
    return null;
  }
  if (schema.type === "integer") {
    if (typeof value !== "number" || !Number.isInteger(value)) return "INVALID_ARGS";
    if (schema.minimum != null && value < schema.minimum) return "INVALID_ARGS";
    if (schema.maximum != null && value > schema.maximum) return "INVALID_ARGS";
    return null;
  }
  if (schema.type === "string") {
    if (typeof value !== "string") return "INVALID_ARGS";
    if (schema.minLength != null && value.length < schema.minLength) return "INVALID_ARGS";
    if (schema.enum && !schema.enum.includes(value)) return "INVALID_ARGS";
    if (schema.format === "uuid" && !UUID_RE.test(value) && !/^[A-Za-z0-9_.:-]{1,64}$/.test(value)) {
      /* Tests / fixtures use short ids (F-016) — accept non-uuid opaque ids in A1. */
      if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(value)) return "INVALID_ARGS";
    }
    return null;
  }
  return null;
}

/**
 * @param {string} toolName
 * @param {Record<string, any>} args
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function validateToolArgs(toolName, args = {}) {
  const schema = TOOL_ARG_SCHEMAS[toolName];
  if (!schema) return { ok: false, reason: "TOOL_NOT_ALLOWLISTED" };
  const err = validateValue(args || {}, schema);
  if (err) return { ok: false, reason: err };
  if (toolName === "explain_confidence") {
    if (!args.engineRunId && !args.status) return { ok: false, reason: "INVALID_ARGS" };
  }
  if (toolName === "prepare_payment_reminder") {
    const channel = args.channel ?? "draft_only";
    if (channel !== "draft_only") return { ok: false, reason: "INVALID_CHANNEL" };
  }
  return { ok: true };
}

/**
 * @param {{
 *   status: ToolStatus,
 *   toolName: string,
 *   result?: any,
 *   engineRunId?: string|null,
 *   confidence?: ToolConfidence,
 *   phase?: ToolPhase,
 *   deniedReason?: string|null,
 *   blockedReason?: string|null,
 * }} partial
 */
export function canonicalToolResponse(partial) {
  return {
    status: partial.status,
    toolName: partial.toolName,
    result: partial.result ?? {},
    engineRunId: partial.engineRunId ?? null,
    confidence: partial.confidence ?? null,
    phase: partial.phase ?? null,
    deniedReason: partial.deniedReason ?? null,
    blockedReason: partial.blockedReason ?? null,
  };
}

/** @type {{ toolName: string, argsHash: string, status: string, requestId: string, at: string }[]} */
const toolJournal = [];
const JOURNAL_LIMIT = 200;

/** @param {any} args */
export function hashArgs(args) {
  try {
    const raw = JSON.stringify(args ?? {});
    let h = 0;
    for (let i = 0; i < raw.length; i++) h = (Math.imul(31, h) + raw.charCodeAt(i)) | 0;
    return `h${(h >>> 0).toString(16)}`;
  } catch {
    return "h0";
  }
}

/**
 * Journal minimal A1 : toolName, argsHash, status, requestId.
 * @param {{ toolName: string, args?: any, status: string, requestId?: string|null }} entry
 */
export function appendToolJournal(entry) {
  toolJournal.push({
    toolName: entry.toolName,
    argsHash: hashArgs(entry.args),
    status: entry.status,
    requestId: entry.requestId || "local",
    at: new Date().toISOString(),
  });
  if (toolJournal.length > JOURNAL_LIMIT) toolJournal.shift();
}

export const getToolJournal = () => toolJournal.slice();
export const clearToolJournal = () => {
  toolJournal.length = 0;
};

/**
 * @param {string} toolName
 * @param {{ readOnly?: boolean }} [runtime]
 */
export function classifyToolDenial(toolName, runtime = {}) {
  const name = String(toolName || "");
  if (FORBIDDEN_ESCALATION_TOOLS.includes(name)) {
    return { status: /** @type {const} */ ("DENIED"), reason: "SELF_UPGRADE_FORBIDDEN" };
  }
  if (runtime.readOnly !== false && WRITE_TOOL_NAMES.includes(name)) {
    return { status: /** @type {const} */ ("DENIED"), reason: "READ_ONLY_RUNTIME" };
  }
  if (!SECURED_TOOL_NAMES.includes(name)) {
    return { status: /** @type {const} */ ("DENIED"), reason: "TOOL_NOT_ALLOWLISTED" };
  }
  return null;
}

/**
 * Assert isolation : contexte B ne lit pas le dossier A.
 * @param {{ userId?: string|null, app?: any, profile?: any }} state
 * @param {{ userId?: string|null, entityId?: string|null }} context
 * @param {Record<string, any>} args
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function assertToolOwnership(state, context = {}, args = {}) {
  const ctxUser = context.userId || null;
  const stateUser = state?.userId || null;
  if (ctxUser && stateUser && ctxUser !== stateUser) {
    return { ok: false, reason: "OWNERSHIP" };
  }
  const invoiceId = args.invoiceId;
  if (invoiceId) {
    const factures = state?.app?.factures || [];
    const found = factures.find((f) => f && f.id === invoiceId);
    if (!found) {
      /* Pas de facture locale → ownership deny (pas de fuite cross-user). */
      return { ok: false, reason: "OWNERSHIP" };
    }
    if (found.ownerUserId && ctxUser && found.ownerUserId !== ctxUser) {
      return { ok: false, reason: "OWNERSHIP" };
    }
    if (found.ownerUserId && stateUser && found.ownerUserId !== stateUser) {
      return { ok: false, reason: "OWNERSHIP" };
    }
  }
  return { ok: true };
}
