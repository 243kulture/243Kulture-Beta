// @ts-check

import { deriveInviteStatus } from "./betaSlots.js";

/** @returns {boolean} */
export function isBetaInviteRequired() {
  const v = typeof import.meta !== "undefined" ? /** @type {any} */ (import.meta).env?.VITE_BETA_INVITE_REQUIRED : undefined;
  if (v === "false" || v === false) return false;
  if (v === "true" || v === true) return true;
  return true;
}

/**
 * @param {string} token
 * @returns {Promise<string>}
 */
export async function hashInviteToken(token) {
  const data = new TextEncoder().encode(token.trim());
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * @param {{
 *   email: string,
 *   revoked_at?: string|null,
 *   redeemed_by?: string|null,
 *   expires_at: string,
 *   status?: string|null,
 *   role?: string|null,
 * } | null} invite
 * @param {{ email: string, now?: Date }} ctx
 */
export function validateInviteRedemption(invite, ctx) {
  const now = ctx.now || new Date();
  if (!invite) return { ok: false, code: "NOT_FOUND" };
  const status = deriveInviteStatus(invite);
  if (status === "DISABLED") return { ok: false, code: "DISABLED" };
  if (status === "ACTIVE") return { ok: false, code: "ALREADY_USED" };
  if (status !== "INVITED") return { ok: false, code: "NOT_FOUND" };
  if (invite.revoked_at) return { ok: false, code: "DISABLED" };
  if (invite.redeemed_by) return { ok: false, code: "ALREADY_USED" };
  if (new Date(invite.expires_at) < now) return { ok: false, code: "EXPIRED" };
  if (invite.email.trim().toLowerCase() !== ctx.email.trim().toLowerCase()) return { ok: false, code: "EMAIL_MISMATCH" };
  return { ok: true, code: "OK", status: "INVITED", role: invite.role === "admin" ? "admin" : "tester" };
}

/** @param {string} token @param {string} _userId */
export async function redeemBetaInvitation(token, _userId) {
  const { getSupabase } = await import("../lib/supabase.js");
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase non configuré");
  const trimmed = token.trim();

  // RPC atomique (membre + invite ACTIVE dans la même transaction) — préféré.
  const { data: rpcData, error: rpcErr } = await sb.rpc("jovatax_redeem_invitation", {
    p_token: trimmed,
  });
  if (!rpcErr && rpcData) {
    if (rpcData.ok) return rpcData;
    if (rpcData.error) throw new Error(rpcData.error);
  }

  // Fallback Edge (déploiements antérieurs) — non transactionnel.
  const { data, error } = await sb.functions.invoke("redeem-beta-invitation", {
    method: "POST",
    body: { token: trimmed },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

/** @param {string} userId */
export async function fetchBetaMember(userId) {
  const { getSupabase } = await import("../lib/supabase.js");
  const sb = getSupabase();
  if (!sb) return false;
  const { data, error } = await sb.from("jovatax_beta_members").select("user_id,role").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data ? { userId: data.user_id, role: data.role || "tester" } : null;
}

/** Statut conformité côté serveur (RPC). */
export async function fetchServerComplianceStatus() {
  const { getSupabase } = await import("../lib/supabase.js");
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("jovatax_compliance_status");
  if (error) throw error;
  return data;
}

/** Compteur de places côté serveur. */
export async function fetchBetaSlotCounts() {
  const { getSupabase } = await import("../lib/supabase.js");
  const sb = getSupabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc("jovatax_beta_slot_counts");
  if (error) throw error;
  return data;
}
