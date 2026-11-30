// @ts-check
/**
 * Automation quotidienne — historique + prefs + honnêteté BLOCKED.
 * Jamais « paiement reçu » sans preuve. Jamais « relance envoyée » si send failed.
 */
import { catalogCanUse } from "../billing/planCatalog.js";
import { preparePaymentReminder, detectPaymentStatus, EMAIL_SEND_PROVIDER_CONFIGURED } from "../billing/paymentReminders.js";
import { buildJovataxAlerts } from "../engine/jovataxAlert.js";
import { getSupabase } from "../lib/supabase.js";
import { applyOverdueFromDates, overdueActionSuggestions } from "./overdue.js";

/** @typedef {{ enabled?: boolean, overdue_detection?: boolean, fiscal_deadline_alerts?: boolean, missing_docs_alerts?: boolean, payment_reminders?: boolean, anomaly_scan?: boolean }} AutomationPrefs */

export const DEFAULT_AUTOMATION_PREFS = /** @type {Required<AutomationPrefs>} */ ({
  enabled: true,
  overdue_detection: true,
  fiscal_deadline_alerts: true,
  missing_docs_alerts: true,
  payment_reminders: false,
  anomaly_scan: true,
});

/**
 * @param {AutomationPrefs | null | undefined} prefs
 */
export function normalizeAutomationPrefs(prefs) {
  return {
    enabled: prefs?.enabled !== false,
    overdue_detection: prefs?.overdue_detection !== false,
    fiscal_deadline_alerts: prefs?.fiscal_deadline_alerts !== false,
    missing_docs_alerts: prefs?.missing_docs_alerts !== false,
    payment_reminders: !!prefs?.payment_reminders,
    anomaly_scan: prefs?.anomaly_scan !== false,
  };
}

/**
 * @param {string} userId
 */
export async function loadAutomationPrefs(userId) {
  const sb = getSupabase();
  if (!sb) return { status: "LOCAL", prefs: DEFAULT_AUTOMATION_PREFS };
  const { data, error } = await sb.from("jovatax_automation_prefs").select("*").eq("user_id", userId).maybeSingle();
  if (error) return { status: "BLOCKED", reason: error.message, prefs: DEFAULT_AUTOMATION_PREFS };
  if (!data) return { status: "OK", prefs: DEFAULT_AUTOMATION_PREFS };
  return { status: "OK", prefs: normalizeAutomationPrefs(data) };
}

/**
 * @param {string} userId
 * @param {AutomationPrefs} prefs
 */
export async function saveAutomationPrefs(userId, prefs) {
  const sb = getSupabase();
  const normalized = normalizeAutomationPrefs(prefs);
  if (!sb) return { status: "LOCAL", prefs: normalized };
  const { error } = await sb.from("jovatax_automation_prefs").upsert({
    user_id: userId,
    ...normalized,
    updated_at: new Date().toISOString(),
  });
  if (error) return { status: "BLOCKED", reason: error.message, prefs: normalized };
  return { status: "OK", prefs: normalized };
}

/**
 * Désactive toute automation pour l'utilisateur (revoke/disable).
 * @param {string} userId
 */
export async function disableAutomation(userId) {
  return saveAutomationPrefs(userId, { ...DEFAULT_AUTOMATION_PREFS, enabled: false, payment_reminders: false });
}

/**
 * @param {{ userId: string, kind: string, status: string, authContext?: object, inputSummary?: object, result?: object, error?: string }} run
 */
export async function recordAutomationRun(run) {
  const sb = getSupabase();
  const entry = {
    user_id: run.userId,
    kind: run.kind,
    status: run.status,
    auth_context: run.authContext || {},
    input_summary: run.inputSummary || {},
    result: run.result || {},
    error: run.error || null,
  };
  if (!sb) {
    return { status: "LOCAL", entry: { ...entry, id: `local_${Date.now()}`, created_at: new Date().toISOString() } };
  }
  const { data, error } = await sb.from("jovatax_automation_runs").insert(entry).select("id, created_at").maybeSingle();
  if (error) return { status: "BLOCKED", reason: error.message, entry };
  return { status: "OK", entry: { ...entry, id: data?.id, created_at: data?.created_at } };
}

/**
 * @param {string} userId
 * @param {number} [limit]
 */
export async function listAutomationRuns(userId, limit = 30) {
  const sb = getSupabase();
  if (!sb) return { status: "LOCAL", runs: [] };
  const { data, error } = await sb
    .from("jovatax_automation_runs")
    .select("id, kind, status, auth_context, input_summary, result, error, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return { status: "BLOCKED", reason: error.message, runs: [] };
  return { status: "OK", runs: data || [] };
}

/**
 * Exécute un cycle d'automation locale (pas de faux succès réseau).
 * @param {{
 *   userId?: string,
 *   plan: string,
 *   prefs?: AutomationPrefs,
 *   factures?: any[],
 *   depenses?: any[],
 *   dashboardRun?: any,
 *   today?: string,
 *   persist?: boolean,
 * }} input
 */
export async function runDailyAutomation(input) {
  const prefs = normalizeAutomationPrefs(input.prefs);
  const today = input.today || new Date().toISOString().slice(0, 10);
  const authContext = {
    plan: input.plan,
    emailProvider: EMAIL_SEND_PROVIDER_CONFIGURED(),
    userId: input.userId || null,
  };

  if (!prefs.enabled) {
    const blocked = {
      status: "skipped",
      kind: "daily_cycle",
      message: "Automation désactivée par l'utilisateur.",
      steps: [],
    };
    if (input.persist && input.userId) {
      await recordAutomationRun({
        userId: input.userId,
        kind: "daily_cycle",
        status: "skipped",
        authContext,
        result: blocked,
      });
    }
    return blocked;
  }

  /** @type {any[]} */
  const steps = [];
  let factures = [...(input.factures || [])];
  let overall = "ok";

  if (prefs.overdue_detection) {
    const overdue = applyOverdueFromDates(factures, today);
    factures = overdue.factures;
    steps.push({
      kind: "overdue_detection",
      status: "ok",
      changed: overdue.changed.length,
      details: overdue.changed,
      suggestions: overdueActionSuggestions(factures, today),
    });
  }

  if (prefs.fiscal_deadline_alerts || prefs.missing_docs_alerts || prefs.anomaly_scan) {
    const alerts = buildJovataxAlerts({
      dashboardRun: input.dashboardRun,
      factures,
      depenses: input.depenses || [],
      today,
    }).filter((a) => {
      if (a.kind === "deadline" && !prefs.fiscal_deadline_alerts) return false;
      if (a.kind === "document" && !prefs.missing_docs_alerts) return false;
      if ((a.kind === "anomaly" || a.kind === "reserve") && !prefs.anomaly_scan) return false;
      return true;
    });
    steps.push({
      kind: "alerts",
      status: "ok",
      count: alerts.length,
      alerts: alerts.slice(0, 20),
    });
  }

  if (prefs.payment_reminders) {
    if (!catalogCanUse(input.plan, "payment_reminders")) {
      steps.push({
        kind: "payment_reminders",
        status: "blocked",
        reason: "PLAN_REQUIRED",
        message: "Relances réservées à Pro+.",
      });
      overall = "partial";
    } else if (!EMAIL_SEND_PROVIDER_CONFIGURED()) {
      const late = factures.filter((f) => f.statut === "en retard").slice(0, 5);
      steps.push({
        kind: "payment_reminders",
        status: "blocked",
        reason: "NO_EMAIL_PROVIDER",
        prepared: late.map((f) => f.id),
        message:
          "Relances préparées localement mais NON ENVOYÉES — aucun fournisseur e-mail (VITE_EMAIL_SEND_READY).",
        honesty: "NOT_SENT",
      });
      overall = "partial";
      // Mark blocked locally — never "sent"
      factures = factures.map((f) =>
        late.some((l) => l.id === f.id) ? { ...f, statut: "relance_bloquee" } : f
      );
    } else {
      const late = factures.filter((f) => f.statut === "en retard").slice(0, 5);
      const results = late.map((f) =>
        preparePaymentReminder({
          plan: input.plan,
          invoiceId: f.id,
          clientEmail: f.clientEmail || f.email,
        })
      );
      const anyBlocked = results.some((r) => r.status === "BLOCKED");
      steps.push({
        kind: "payment_reminders",
        status: anyBlocked ? "partial" : "ok",
        results,
        honesty: "PROVIDER_PATH_ONLY",
      });
      if (anyBlocked) overall = "partial";
    }
  }

  // Payment tracking honesty pass (never invent received)
  const trackSample = factures.filter((f) => f.statut === "en retard" || f.statut === "en attente").slice(0, 3);
  if (trackSample.length && catalogCanUse(input.plan, "payment_tracking")) {
    const tracks = trackSample.map((f) =>
      detectPaymentStatus({
        plan: input.plan,
        invoiceId: f.id,
        jovataxPayments: f.payments || [],
        bankTransactions: null,
      })
    );
    const falsePaid = tracks.filter((t) => t.paid && t.source === "invented");
    steps.push({
      kind: "payment_tracking",
      status: falsePaid.length ? "failed" : "ok",
      tracks,
      message: "Aucun paiement inventé — sources Jovatax / banque vérifiée uniquement.",
    });
  }

  const result = {
    status: overall,
    kind: "daily_cycle",
    today,
    factures,
    steps,
    message: overall === "ok" ? "Cycle automation terminé." : "Cycle partiel — voir étapes BLOCKED.",
  };

  if (input.persist && input.userId) {
    await recordAutomationRun({
      userId: input.userId,
      kind: "daily_cycle",
      status: overall === "ok" ? "ok" : overall === "partial" ? "partial" : "blocked",
      authContext,
      inputSummary: {
        invoiceCount: (input.factures || []).length,
        prefs,
      },
      result: { stepCount: steps.length, status: overall },
    });
  }

  return result;
}
