// @ts-check
/**
 * Espace comptable sécurisé — invite / accept / revoke / share sélectif.
 * Pro+ ouvre la capacité ; un grant explicite est toujours requis (pas d'auto-share).
 */
import { catalogCanUse } from "../billing/planCatalog.js";
import { getSupabase } from "../lib/supabase.js";

/** @typedef {{ invoices?: boolean, expenses?: boolean, documents?: boolean, reports?: boolean }} ShareScopes */
/** @typedef {{ view?: boolean, download?: boolean, comment?: boolean, modify?: boolean }} SharePermissions */

export const DEFAULT_SCOPES = /** @type {ShareScopes} */ ({
  invoices: false,
  expenses: false,
  documents: false,
  reports: false,
});

export const DEFAULT_PERMISSIONS = /** @type {SharePermissions} */ ({
  view: true,
  download: false,
  comment: false,
  modify: false,
});

/**
 * @param {string | null | undefined} plan
 */
export function canUseAccountantExchange(plan) {
  return catalogCanUse(plan, "accountant_exchange");
}

/**
 * Normalise scopes — jamais « tout vrai » par défaut.
 * @param {ShareScopes | null | undefined} scopes
 * @returns {ShareScopes}
 */
export function normalizeScopes(scopes) {
  return {
    invoices: !!scopes?.invoices,
    expenses: !!scopes?.expenses,
    documents: !!scopes?.documents,
    reports: !!scopes?.reports,
  };
}

/**
 * @param {SharePermissions | null | undefined} perms
 * @returns {SharePermissions}
 */
export function normalizePermissions(perms) {
  return {
    view: perms?.view !== false,
    download: !!perms?.download,
    comment: !!perms?.comment,
    // modify never implied — accountant write stays denied at RLS for ledger tables
    modify: !!perms?.modify,
  };
}

/**
 * @param {ShareScopes} scopes
 */
export function hasAnyScope(scopes) {
  const s = normalizeScopes(scopes);
  return !!(s.invoices || s.expenses || s.documents || s.reports);
}

/**
 * Invite sécurisée (RPC). Sans provider e-mail : retourne le jeton pour transmission manuelle honnête.
 * @param {{ plan: string, email: string, scopes?: ShareScopes, permissions?: SharePermissions, label?: string }} input
 */
export async function inviteAccountant(input) {
  if (!canUseAccountantExchange(input.plan)) {
    return {
      status: "BLOCKED",
      reason: "PLAN_REQUIRED",
      message: "L'échange comptable sécurisé est réservé à Pro+. Pro+ n'active pas le partage automatiquement.",
    };
  }
  const scopes = normalizeScopes(input.scopes);
  if (!hasAnyScope(scopes)) {
    return {
      status: "BLOCKED",
      reason: "SCOPES_REQUIRED",
      message: "Choisis au moins une catégorie à partager (factures, dépenses, documents ou rapports).",
    };
  }
  const permissions = normalizePermissions(input.permissions);
  const sb = getSupabase();
  if (!sb) {
    return {
      status: "BLOCKED",
      reason: "NO_SUPABASE",
      message: "Supabase indisponible — invitation non créée.",
    };
  }
  const { data, error } = await sb.rpc("jovatax_invite_accountant", {
    p_email: input.email,
    p_scopes: scopes,
    p_permissions: permissions,
    p_label: input.label || null,
  });
  if (error) {
    return {
      status: "BLOCKED",
      reason: error.message,
      message: "Invitation échouée — aucun accès accordé.",
    };
  }
  return {
    status: "OK",
    grantId: data?.grant_id,
    inviteToken: data?.invite_token,
    expiresAt: data?.expires_at,
    message:
      data?.message ||
      "Invitation créée. Transmets le jeton à ton comptable — aucun e-mail automatique sans provider.",
    emailSend: "NOT_SENT",
    raw: data,
  };
}

/**
 * @param {string} token
 */
export async function acceptAccountantInvite(token) {
  const sb = getSupabase();
  if (!sb) {
    return { status: "BLOCKED", reason: "NO_SUPABASE", message: "Supabase indisponible." };
  }
  const { data, error } = await sb.rpc("jovatax_accept_accountant_invite", { p_token: token });
  if (error) {
    return { status: "BLOCKED", reason: error.message, message: "Acceptation refusée." };
  }
  return { status: "OK", grantId: data?.grant_id, clientUserId: data?.client_user_id, raw: data };
}

/**
 * Révocation immédiate — status revoked ; RLS coupe l'accès.
 * @param {string} grantId
 * @param {string} [reason]
 */
export async function revokeAccountantGrant(grantId, reason = "user_revoke") {
  const sb = getSupabase();
  if (!sb) {
    return { status: "BLOCKED", reason: "NO_SUPABASE", message: "Supabase indisponible." };
  }
  const { data, error } = await sb.rpc("jovatax_revoke_accountant_grant", {
    p_grant_id: grantId,
    p_reason: reason,
  });
  if (error) {
    return { status: "BLOCKED", reason: error.message, message: "Révocation échouée." };
  }
  return { status: "OK", grantId: data?.grant_id, revoked: true, raw: data };
}

/**
 * @param {{ grantId: string, scopes: ShareScopes, permissions?: SharePermissions, plan: string }} input
 */
export async function updateAccountantShare(input) {
  if (!canUseAccountantExchange(input.plan)) {
    return { status: "BLOCKED", reason: "PLAN_REQUIRED", message: "Partage réservé à Pro+." };
  }
  const scopes = normalizeScopes(input.scopes);
  const permissions = input.permissions ? normalizePermissions(input.permissions) : null;
  const sb = getSupabase();
  if (!sb) {
    return { status: "BLOCKED", reason: "NO_SUPABASE", message: "Supabase indisponible." };
  }
  const { data, error } = await sb.rpc("jovatax_update_accountant_share", {
    p_grant_id: input.grantId,
    p_scopes: scopes,
    p_permissions: permissions,
  });
  if (error) {
    return { status: "BLOCKED", reason: error.message, message: "Mise à jour du partage échouée." };
  }
  return { status: "OK", raw: data };
}

/**
 * @param {string} userId client
 */
export async function listClientGrants(userId) {
  const sb = getSupabase();
  if (!sb) return { status: "BLOCKED", grants: [] };
  const { data, error } = await sb
    .from("jovatax_accountant_grants")
    .select(
      "id, accountant_email, accountant_user_id, status, share_scopes, permissions, label, created_at, accepted_at, revoked_at, invite_expires_at"
    )
    .eq("client_user_id", userId)
    .order("created_at", { ascending: false });
  if (error) return { status: "BLOCKED", reason: error.message, grants: [] };
  return { status: "OK", grants: data || [] };
}

/**
 * @param {string} accountantUserId
 */
export async function listAccountantGrants(accountantUserId) {
  const sb = getSupabase();
  if (!sb) return { status: "BLOCKED", grants: [] };
  const { data, error } = await sb
    .from("jovatax_accountant_grants")
    .select(
      "id, client_user_id, accountant_email, status, share_scopes, permissions, label, created_at, accepted_at"
    )
    .eq("accountant_user_id", accountantUserId)
    .eq("status", "active")
    .order("created_at", { ascending: false });
  if (error) return { status: "BLOCKED", reason: error.message, grants: [] };
  return { status: "OK", grants: data || [] };
}

/**
 * @param {string} grantId
 * @param {number} [limit]
 */
export async function listAccessLog(grantId, limit = 50) {
  const sb = getSupabase();
  if (!sb) return { status: "BLOCKED", entries: [] };
  const { data, error } = await sb
    .from("jovatax_accountant_access_log")
    .select("id, action, resource_type, resource_id, meta, created_at, actor_user_id")
    .eq("grant_id", grantId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return { status: "BLOCKED", reason: error.message, entries: [] };
  return { status: "OK", entries: data || [] };
}

/**
 * @param {{ grantId: string, body: string, resourceType?: string, resourceId?: string }} input
 */
export async function addAccountantComment(input) {
  const sb = getSupabase();
  if (!sb) return { status: "BLOCKED", reason: "NO_SUPABASE" };
  const { data, error } = await sb.rpc("jovatax_accountant_add_comment", {
    p_grant_id: input.grantId,
    p_body: input.body,
    p_resource_type: input.resourceType || "dossier",
    p_resource_id: input.resourceId || null,
  });
  if (error) return { status: "BLOCKED", reason: error.message };
  return { status: "OK", commentId: data?.comment_id, raw: data };
}

/**
 * Pure: may accountant download given grant row?
 * @param {{ permissions?: SharePermissions, status?: string } | null} grant
 */
export function canDownload(grant) {
  return grant?.status === "active" && !!grant?.permissions?.download;
}

/**
 * Pure: may accountant modify ledger? Product rule: modify flag alone is insufficient —
 * RLS still denies write on invoices/expenses. Used for UI honesty.
 * @param {{ permissions?: SharePermissions, status?: string } | null} grant
 */
export function canModifyLedger(_grant) {
  return false; // ledger write never via accountant JWT in this release
}

/**
 * @param {{ permissions?: SharePermissions, status?: string } | null} grant
 */
export function canComment(grant) {
  return grant?.status === "active" && !!grant?.permissions?.comment;
}
