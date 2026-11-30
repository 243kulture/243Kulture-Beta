// @ts-check
/**
 * Outils IA sécurisés — allowlist contrôlée uniquement (contrat A1).
 * JAMAIS d'accès DB général, secrets, SQL libre, ou lecture cross-user.
 * Les tools lisent uniquement le state app déjà autorisé + RPCs gated.
 * Pas de nouveau moteur fiscal — réutilise taxEngine / alertes / overdue existants.
 */
import { catalogCanUse } from "../../billing/planCatalog.js";
import { computeDashboard } from "../taxEngine.js";
import { buildJovataxAlerts } from "../jovataxAlert.js";
import { applyOverdueFromDates } from "../../automation/overdue.js";
import { personalizationLevel, mayUseAccountingData } from "../../billing/personalization.js";
import { getTrace } from "../core/trace.js";
import {
  SECURED_TOOL_NAMES,
  validateToolArgs,
  canonicalToolResponse,
  appendToolJournal,
  classifyToolDenial,
  assertToolOwnership,
} from "./toolContract.js";

export { SECURED_TOOL_NAMES };

/** Avoid importing paymentReminders.js here (Vite import.meta.env) — keep engine typecheck clean. */
function emailProviderConfigured() {
  try {
    // @ts-ignore Vite env — optional in Node/tests
    return typeof import.meta !== "undefined" && import.meta.env?.VITE_EMAIL_SEND_READY === "true";
  } catch {
    return false;
  }
}

/**
 * @param {string} name
 */
export function isSecuredToolAllowed(name) {
  return SECURED_TOOL_NAMES.includes(name);
}

/**
 * Normalise une réponse outil vers le shape canonique A1 + champs legacy (tests / UI).
 * @param {string} toolName
 * @param {Record<string, any>} raw
 * @param {{ requestId?: string|null, args?: any }} [meta]
 */
function wrapToolResult(toolName, raw, meta = {}) {
  const status = raw.status === "READY" ? "OK" : raw.status === "PAID" || raw.status === "UNPAID_OR_UNKNOWN" ? "OK" : raw.status;
  const denied = status === "DENIED";
  const blocked = status === "BLOCKED";
  const canonical = canonicalToolResponse({
    status: /** @type {any} */ (denied || blocked || status === "ERROR" || status === "OK" ? status : "ERROR"),
    toolName,
    result: raw.data ?? raw.payload ?? (raw.status === "PAID" || raw.status === "UNPAID_OR_UNKNOWN" ? raw : raw.result) ?? {},
    engineRunId: raw.engineRunId ?? raw.traceId ?? null,
    confidence: raw.confidence ?? null,
    phase: denied || blocked ? "blocked" : raw.phase ?? (raw.confidence ? "estimation" : "explanation"),
    deniedReason: denied ? raw.reason || raw.deniedReason || null : null,
    blockedReason: blocked ? raw.reason || raw.blockedReason || null : null,
  });
  appendToolJournal({
    toolName,
    args: meta.args,
    status: canonical.status,
    requestId: meta.requestId,
  });
  return {
    ...raw,
    ...canonical,
    tool: toolName,
    reason: raw.reason || canonical.deniedReason || canonical.blockedReason || undefined,
    message: raw.message,
    data: raw.data ?? canonical.result,
    limits: raw.limits,
    honesty: raw.honesty,
    payload: raw.payload,
    paid: raw.paid,
    source: raw.source,
    detail: raw.detail,
  };
}

/**
 * @param {import("./chatbot.js").ChatState | { plan?: string, profile?: any, app?: any, userId?: string }} state
 * @param {string} toolName
 * @param {Record<string, any>} [args]
 * @param {{
 *   context?: { userId?: string|null, entityId?: string|null, planId?: string, delegationGrantId?: string|null, requestId?: string },
 *   readOnly?: boolean,
 * }} [opts]
 */
export function runSecuredTool(state, toolName, args = {}, opts = {}) {
  const context = {
    userId: opts.context?.userId ?? state?.userId ?? null,
    entityId: opts.context?.entityId ?? null,
    planId: opts.context?.planId ?? state?.plan ?? "essentiel",
    delegationGrantId: opts.context?.delegationGrantId ?? null,
    requestId: opts.context?.requestId ?? `req-${Date.now()}`,
  };
  const readOnly = opts.readOnly !== false;
  const meta = { requestId: context.requestId, args };

  const early = classifyToolDenial(toolName, { readOnly });
  if (early) {
    return wrapToolResult(
      toolName,
      {
        status: early.status,
        reason: early.reason,
        message:
          early.reason === "READ_ONLY_RUNTIME"
            ? `Outil « ${toolName} » refusé — runtime lecture seule (A2).`
            : early.reason === "SELF_UPGRADE_FORBIDDEN"
              ? `Outil « ${toolName} » refusé — self-upgrade / grant interdit.`
              : `Outil « ${toolName} » refusé — pas dans l'allowlist serveur contrôlée. Aucun accès DB/secrets.`,
        confidence: null,
        phase: "blocked",
      },
      meta
    );
  }

  const validated = validateToolArgs(toolName, args);
  if (!validated.ok) {
    const reason = /** @type {{ ok: false, reason: string }} */ (validated).reason;
    return wrapToolResult(
      toolName,
      {
        status: "DENIED",
        reason,
        message:
          reason === "INVALID_CHANNEL"
            ? "Canal non autorisé en A1 — seul draft_only est accepté."
            : "Arguments hors schéma (additionalProperties / types).",
        confidence: null,
        phase: "blocked",
      },
      meta
    );
  }

  const owned = assertToolOwnership(state, context, args);
  if (!owned.ok) {
    return wrapToolResult(
      toolName,
      {
        status: "DENIED",
        reason: "OWNERSHIP",
        message: "Accès refusé — isolation utilisateur (RLS / assert owner).",
        confidence: null,
        phase: "blocked",
      },
      meta
    );
  }

  const plan = state.plan || context.planId || "essentiel";
  const app = state.app || {};
  const profile = state.profile;
  const perso = personalizationLevel(plan);

  /** @type {Record<string, any>} */
  let raw;

  switch (toolName) {
    case "get_profile_summary": {
      raw = {
        status: "OK",
        tool: toolName,
        data: {
          personalization: perso,
          hasProfile: !!profile,
          openQuestions: profile?.openQuestions || [],
          fields: profile
            ? Object.keys(profile)
                .filter((k) => !/secret|token|password|key/i.test(k))
                .slice(0, 40)
            : [],
        },
        confidence: "CONFIRMED",
        limits: "Résumé champs — pas d'export secrets.",
        phase: "explanation",
      };
      break;
    }
    case "get_dashboard_snapshot": {
      if (perso === "limited" && !args.forceEstimate) {
        raw = {
          status: "OK",
          tool: toolName,
          data: { personalization: "limited", hint: "Upgrade pour personnalisation sur données autorisées." },
          confidence: "ESTIMATE",
          phase: "estimation",
        };
        break;
      }
      const authorized = mayUseAccountingData(plan);
      const factures = authorized ? app.factures || [] : [];
      const depenses = authorized ? app.depenses || [] : [];
      const dash = computeDashboard({ factures, depenses, profile, today: app.today }, { plan });
      raw = {
        status: "OK",
        tool: toolName,
        data: {
          tva: dash?.result?.tva,
          cotis: dash?.result?.cotis,
          impots: dash?.result?.impots,
          aToi: dash?.result?.aToi,
          vatDeadline: dash?.result?.analysis?.vatDeadline || null,
          accountingDataUsed: authorized,
          taxYear: args.taxYear ?? null,
        },
        confidence: dash?.confidence?.status || "ESTIMATE",
        engineRunId: dash?.traceId || null,
        limits: authorized ? "Données dossier autorisées par plan." : "Sans données comptables autorisées — snapshot limité.",
        phase: "estimation",
      };
      break;
    }
    case "list_alerts": {
      if (!mayUseAccountingData(plan)) {
        raw = {
          status: "OK",
          tool: toolName,
          data: { alerts: [], reason: "accounting_data_not_authorized" },
          confidence: "ESTIMATE",
          phase: "estimation",
        };
        break;
      }
      const limit = typeof args.limit === "number" ? args.limit : 20;
      const alerts = buildJovataxAlerts({
        dashboardRun: args.dashboardRun,
        factures: app.factures || [],
        depenses: app.depenses || [],
        today: app.today,
      }).slice(0, limit);
      raw = { status: "OK", tool: toolName, data: { alerts }, confidence: "ESTIMATE", phase: "estimation" };
      break;
    }
    case "detect_overdue": {
      const { factures, changed } = applyOverdueFromDates(app.factures || [], app.today);
      const limit = typeof args.limit === "number" ? args.limit : 20;
      raw = {
        status: "OK",
        tool: toolName,
        data: {
          changed: changed.slice(0, limit),
          count: changed.length,
          previewIds: factures
            .filter((f) => f.statut === "en retard")
            .map((f) => f.id)
            .slice(0, 10),
        },
        confidence: "CONFIRMED",
        limits: "Basé uniquement sur echeance < today et statut ouvert — aucun paiement inventé.",
        phase: "explanation",
      };
      break;
    }
    case "prepare_payment_reminder": {
      if (!catalogCanUse(plan, "payment_reminders")) {
        raw = {
          status: "BLOCKED",
          reason: "PLAN_REQUIRED",
          message: "Relances réservées à Pro+.",
          tool: toolName,
          phase: "blocked",
        };
        break;
      }
      const channel = args.channel ?? "draft_only";
      if (channel !== "draft_only") {
        raw = {
          status: "DENIED",
          reason: "INVALID_CHANNEL",
          message: "Seul channel draft_only est autorisé en A1.",
          tool: toolName,
          phase: "blocked",
        };
        break;
      }
      const invoice = (app.factures || []).find((f) => f.id === args.invoiceId);
      raw = {
        status: "OK",
        tool: toolName,
        data: {
          draft: {
            invoiceId: args.invoiceId,
            client: invoice?.client || null,
            channel: "draft_only",
            subject: `Relance facture ${args.invoiceId}`,
            body: `Bonjour,\n\nSauf erreur, la facture ${args.invoiceId} reste en attente de règlement.\nMerci de nous confirmer le paiement.\n\n— Brouillon Jovatax (non envoyé)`,
            sent: false,
          },
        },
        payload: { invoiceId: args.invoiceId, channel: "draft_only" },
        honesty: "DRAFT_ONLY_NOT_SENT",
        confidence: "CONFIRMED",
        limits: "Brouillon local uniquement — aucun envoi e-mail/Peppol.",
        phase: "proposal",
      };
      /* Send path hors A1 : si un jour channel=email sans provider → BLOCKED. */
      if (args._forceSendPath && !emailProviderConfigured()) {
        raw = {
          status: "BLOCKED",
          reason: "NO_EMAIL_PROVIDER",
          message: "Aucun fournisseur e-mail — relance non envoyée (aucun faux succès).",
          tool: toolName,
          honesty: "NOT_SENT",
          phase: "blocked",
        };
      }
      break;
    }
    case "detect_payment_status": {
      if (!catalogCanUse(plan, "payment_tracking")) {
        raw = { status: "BLOCKED", reason: "PLAN_REQUIRED", paid: false, tool: toolName, phase: "blocked" };
        break;
      }
      const payments = app.jovataxPayments || [];
      const local = payments.find(
        (p) => p.invoiceId === args.invoiceId && p.status === "paid" && p.source && p.source !== "invented"
      );
      if (local) {
        raw = {
          status: "PAID",
          paid: true,
          source: "jovatax_payment_data",
          confidence: "CONFIRMED",
          tool: toolName,
          data: { paid: true, invoiceId: args.invoiceId, source: "jovatax_payment_data" },
          phase: "explanation",
        };
        break;
      }
      raw = {
        status: "UNPAID_OR_UNKNOWN",
        paid: false,
        confidence: "ESTIMATE",
        tool: toolName,
        detail: "Aucune preuve de paiement — jamais d'invention.",
        data: { paid: false, invoiceId: args.invoiceId },
        phase: "estimation",
      };
      break;
    }
    case "explain_confidence": {
      const map = {
        CONFIRMED: "Résultat aligné sur une règle moteur avec données suffisantes.",
        ESTIMATE: "Estimation prudente — à valider (hypothèse ou donnée incomplète).",
        MISSING_INFORMATION: "Information manquante — complète le profil ou le justificatif.",
        ACCOUNTANT_REQUIRED: "Hors autonomie produit — validation comptable recommandée.",
        BLOCKED: "Action bloquée (plan, provider, ou sécurité) — aucun faux succès.",
        RULE_CONFLICT: "Conflit de règles — ne pas trancher automatiquement.",
      };
      let status = args.status || null;
      let engineRunId = args.engineRunId || null;
      if (engineRunId) {
        const trace = getTrace(engineRunId);
        if (trace?.confidence?.status) status = trace.confidence.status;
      }
      if (!status) status = "ESTIMATE";
      raw = {
        status: "OK",
        tool: toolName,
        data: { status, explanation: map[status] || map.ESTIMATE, engineRunId },
        confidence: "CONFIRMED",
        engineRunId,
        phase: "explanation",
      };
      break;
    }
    default:
      raw = { status: "DENIED", reason: "UNREACHABLE", phase: "blocked" };
  }

  return wrapToolResult(toolName, raw, meta);
}
