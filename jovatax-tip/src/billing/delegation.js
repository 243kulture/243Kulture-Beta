// @ts-check
import { catalogCanUse, normalizePlan } from "./planCatalog.js";
import { getSupabase } from "../lib/supabase.js";

/**
 * Délégation Pro+ — autorisation temporaire (ex. 1 h de travail autonome).
 * Ne contourne jamais les permissions serveur.
 */

/** Actions toujours soumises à confirmation, même avec délégation active. */
export const ALWAYS_CONFIRM_ACTIONS = new Set([
  "start_payment",
  "change_bank_details",
  "tax_filing",
  "issue_invoice",
  "cancel_invoice",
  "change_fiscal_data",
  "sign_contract",
  "exceptional_communication",
  "irreversible_financial",
  "send_peppol",
  "delete_data",
]);

/** Catégories auto-autorisables (réversibles) si listées dans le grant. */
export const REVERSIBLE_AUTO_CATEGORIES = new Set([
  "analyze_dossier",
  "propose_reminders",
  "draft_reports",
  "classify_expenses",
  "prepare_obligation_checklist",
  "update_local_status",
]);

/**
 * @typedef {Object} DelegationConsent
 * @property {number} durationMinutes
 * @property {string[]} taskCategories
 * @property {string[]} dataAccess
 * @property {string[]} autoActions
 * @property {string[]} stillNeedConfirm
 * @property {{ maxAmountEur?: number | null, currency?: string }} financialLimits
 * @property {string[]} revokeConditions
 * @property {boolean} termsAcknowledged
 * @property {string} acknowledgedAt
 */

/**
 * @typedef {Object} DelegationGrant
 * @property {string} id
 * @property {string} userId
 * @property {"pending_confirm"|"active"|"expired"|"revoked"|"completed"} status
 * @property {string} startsAt
 * @property {string} expiresAt
 * @property {DelegationConsent} consent
 * @property {string} [revokedAt]
 * @property {string} [revokeReason]
 */

/**
 * Prépare un grant — pas d'activation sans confirm explicite des champs requis.
 * @param {{ userId: string, plan: string, durationMinutes?: number, taskCategories?: string[], dataAccess?: string[], autoActions?: string[], financialLimits?: { maxAmountEur?: number|null }, now?: Date }} input
 */
export function prepareDelegationGrant(input) {
  if (!catalogCanUse(input.plan, "delegation")) {
    return {
      ok: false,
      blocked: true,
      reason: "PLAN_REQUIRED",
      message: "La délégation autonome est réservée à Pro+.",
    };
  }
  const durationMinutes = Math.min(Math.max(input.durationMinutes || 60, 5), 240);
  const taskCategories = (input.taskCategories || ["analyze_dossier", "propose_reminders"]).filter((c) =>
    REVERSIBLE_AUTO_CATEGORIES.has(c)
  );
  if (!taskCategories.length) {
    return { ok: false, blocked: true, reason: "NO_CATEGORIES", message: "Sélectionne au moins une catégorie de tâches autorisées." };
  }
  const now = input.now || new Date();
  const startsAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + durationMinutes * 60_000).toISOString();
  /** @type {DelegationConsent} */
  const consent = {
    durationMinutes,
    taskCategories,
    dataAccess: input.dataAccess || ["profile", "invoices", "expenses", "documents"],
    autoActions: (input.autoActions || taskCategories).filter((a) => !ALWAYS_CONFIRM_ACTIONS.has(a)),
    stillNeedConfirm: [...ALWAYS_CONFIRM_ACTIONS],
    financialLimits: {
      maxAmountEur: input.financialLimits?.maxAmountEur ?? 0,
      currency: "EUR",
    },
    revokeConditions: [
      "Révocation immédiate par l'utilisateur",
      "Expiration automatique à la fin de la durée",
      "L'IA ne peut pas renouveler silencieusement",
      "Toute décision hors catégories autorisées est refusée",
    ],
    termsAcknowledged: false,
    acknowledgedAt: "",
  };
  return {
    ok: true,
    requiresConfirm: true,
    preview: {
      id: `dlg-preview-${now.getTime()}`,
      userId: input.userId,
      status: /** @type {const} */ ("pending_confirm"),
      startsAt,
      expiresAt,
      consent,
    },
    legalNotice:
      "Textes contractuels fournis en brouillon pour revue avocat — non validés juridiquement. La délégation n'exonère pas Jovatax de ses obligations légales.",
  };
}

/**
 * Active après confirmation explicite de TOUS les champs.
 * @param {ReturnType<typeof prepareDelegationGrant>["preview"]} preview
 * @param {{ termsAcknowledged: boolean, confirmDuration: boolean, confirmCategories: boolean, confirmDataAccess: boolean, confirmAutoActions: boolean, confirmStillNeedConfirm: boolean, confirmFinancialLimits: boolean, confirmRevoke: boolean, now?: Date }} confirm
 */
export function activateDelegationGrant(preview, confirm) {
  if (!preview) return { ok: false, reason: "NO_PREVIEW" };
  const checks = [
    confirm.termsAcknowledged,
    confirm.confirmDuration,
    confirm.confirmCategories,
    confirm.confirmDataAccess,
    confirm.confirmAutoActions,
    confirm.confirmStillNeedConfirm,
    confirm.confirmFinancialLimits,
    confirm.confirmRevoke,
  ];
  if (checks.some((c) => !c)) {
    return { ok: false, reason: "INCOMPLETE_CONFIRM", message: "Confirme chaque point (durée, catégories, données, auto-actions, confirmations restantes, limites, révocation, termes)." };
  }
  const now = confirm.now || new Date();
  const durationMs = preview.consent.durationMinutes * 60_000;
  /** @type {DelegationGrant} */
  const grant = {
    id: `dlg-${now.getTime()}`,
    userId: preview.userId,
    status: "active",
    startsAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + durationMs).toISOString(),
    consent: {
      ...preview.consent,
      termsAcknowledged: true,
      acknowledgedAt: now.toISOString(),
    },
  };
  return { ok: true, grant };
}

/**
 * @param {DelegationGrant | null | undefined} grant
 * @param {Date} [now]
 */
export function refreshGrantStatus(grant, now = new Date()) {
  if (!grant) return null;
  if (grant.status === "revoked" || grant.status === "completed") return grant;
  if (grant.status === "active" && new Date(grant.expiresAt).getTime() <= now.getTime()) {
    return { ...grant, status: /** @type {const} */ ("expired") };
  }
  return grant;
}

/**
 * L'IA ne peut pas renouveler silencieusement.
 * @param {DelegationGrant} grant
 */
export function attemptSilentRenew(grant) {
  return {
    ok: false,
    blocked: true,
    reason: "SILENT_RENEW_FORBIDDEN",
    message: "Le renouvellement silencieux de délégation est interdit. Une nouvelle confirmation explicite est requise.",
    grant,
  };
}

/**
 * @param {DelegationGrant | null | undefined} grant
 * @param {string} actionKind
 * @param {{ category?: string, amountEur?: number, now?: Date }} [ctx]
 */
export function canAutoExecute(grant, actionKind, ctx = {}) {
  const g = refreshGrantStatus(grant, ctx.now);
  if (!g || g.status !== "active") {
    return { allowed: false, needsConfirm: true, reason: "NO_ACTIVE_GRANT" };
  }
  if (ALWAYS_CONFIRM_ACTIONS.has(actionKind)) {
    return { allowed: false, needsConfirm: true, reason: "ALWAYS_CONFIRM", message: "Action sensible — confirmation obligatoire même avec délégation." };
  }
  const cat = ctx.category || actionKind;
  if (!g.consent.taskCategories.includes(cat) && !g.consent.autoActions.includes(actionKind)) {
    return { allowed: false, needsConfirm: true, reason: "OUTSIDE_AUTHORIZED_CATEGORIES" };
  }
  const max = g.consent.financialLimits?.maxAmountEur;
  if (max != null && ctx.amountEur != null && ctx.amountEur > max) {
    return { allowed: false, needsConfirm: true, reason: "FINANCIAL_LIMIT" };
  }
  return { allowed: true, needsConfirm: false, reason: "DELEGATED_AUTO" };
}

/**
 * @param {DelegationGrant} grant
 * @param {string} [reason]
 * @param {Date} [now]
 */
export function revokeDelegationGrant(grant, reason = "user_revoke", now = new Date()) {
  return {
    ...grant,
    status: /** @type {const} */ ("revoked"),
    revokedAt: now.toISOString(),
    revokeReason: reason,
  };
}

/**
 * Entrée journal avant/après.
 * @param {{ grantId: string, actionKind: string, before: any, after: any, status: "executed"|"blocked"|"needs_intervention"|"confirmed", note?: string }} entry
 */
export function journalEntry(entry) {
  return {
    id: `j-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toISOString(),
    ...entry,
  };
}

/** Persistance serveur */
export async function createDelegationOnServer(consentPayload) {
  const sb = getSupabase();
  if (!sb) return { ok: false, reason: "NO_SUPABASE" };
  const { data, error } = await sb.rpc("jovatax_create_delegation", { p_consent: consentPayload });
  if (error) return { ok: false, reason: error.message };
  return { ok: true, grant: data };
}

export async function revokeDelegationOnServer(grantId, reason = "user_revoke") {
  const sb = getSupabase();
  if (!sb) return { ok: false, reason: "NO_SUPABASE" };
  const { data, error } = await sb.rpc("jovatax_revoke_delegation", { p_grant_id: grantId, p_reason: reason });
  if (error) return { ok: false, reason: error.message };
  return { ok: true, grant: data };
}

export async function fetchActiveDelegation() {
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("jovatax_active_delegation");
  if (error || !data) return null;
  return data;
}

/**
 * Journal serveur — trail complet (avant/après) pour actions délégation.
 * @param {{ grantId: string, actionKind: string, before?: any, after?: any, status?: string, note?: string }} entry
 */
export async function logDelegationActionOnServer(entry) {
  const sb = getSupabase();
  if (!sb) return { ok: false, reason: "NO_SUPABASE", local: journalEntry(entry) };
  const { data, error } = await sb.rpc("jovatax_log_delegation_action", {
    p_grant_id: entry.grantId,
    p_action_kind: entry.actionKind,
    p_before: entry.before ?? null,
    p_after: entry.after ?? null,
    p_status: entry.status || "executed",
    p_note: entry.note || null,
  });
  if (error) return { ok: false, reason: error.message, local: journalEntry(entry) };
  return { ok: true, server: data, local: journalEntry(entry) };
}

/**
 * Normalise une ligne RPC grant → DelegationGrant client.
 * @param {any} row
 * @returns {DelegationGrant | null}
 */
export function grantFromServerRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id || row.userId,
    status: row.status,
    startsAt: row.starts_at || row.startsAt,
    expiresAt: row.expires_at || row.expiresAt,
    consent: row.consent,
    revokedAt: row.revoked_at || row.revokedAt,
    revokeReason: row.revoke_reason || row.revokeReason,
  };
}

/** @param {string} plan */
export function delegationAvailable(plan) {
  return catalogCanUse(plan, "delegation") && normalizePlan(plan) === "pro_plus";
}
