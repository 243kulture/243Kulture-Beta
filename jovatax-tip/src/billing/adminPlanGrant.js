// @ts-check
/**
 * Client wrappers — grant/revoke Pro test bêta (admin only).
 * Never writes plan/plan_source from the browser; RPCs are the only path.
 */

/**
 * @typedef {{
 *   userId: string,
 *   email: string,
 *   role: string,
 *   inviteStatus: string,
 *   plan: string,
 *   planSource: string,
 *   testAccess: boolean,
 *   joinedAt?: string | null,
 * }} BetaPlanTarget
 */

/**
 * @returns {Promise<{ ok: boolean, members: BetaPlanTarget[], error?: string, reason?: string }>}
 */
export async function listBetaPlanTargets() {
  try {
    const { getSupabase, isSupabaseConfigured } = await import("../lib/supabase.js");
    if (!isSupabaseConfigured()) return { ok: false, members: [], reason: "OFFLINE" };
    const sb = getSupabase();
    if (!sb) return { ok: false, members: [], reason: "NO_SUPABASE" };
    const { data, error } = await sb.rpc("jovatax_admin_list_beta_plan_targets");
    if (error) {
      const msg = error.message || String(error);
      if (/forbidden/i.test(msg)) return { ok: false, members: [], reason: "FORBIDDEN", error: msg };
      return { ok: false, members: [], error: msg };
    }
    const members = Array.isArray(data?.members) ? data.members : [];
    return {
      ok: true,
      members: members.map((m) => ({
        userId: String(m.userId || m.user_id || ""),
        email: String(m.email || ""),
        role: String(m.role || "tester"),
        inviteStatus: String(m.inviteStatus || m.invite_status || ""),
        plan: String(m.plan || "essentiel"),
        planSource: String(m.planSource || m.plan_source || "default"),
        testAccess: m.testAccess === true || m.test_access === true,
        joinedAt: m.joinedAt || m.joined_at || null,
      })),
    };
  } catch (e) {
    return { ok: false, members: [], error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * @param {{ targetUserId: string, plan?: string, reason?: string | null }} args
 */
export async function grantBetaTestPlan({ targetUserId, plan = "pro_plus", reason = null }) {
  try {
    const { getSupabase, isSupabaseConfigured } = await import("../lib/supabase.js");
    if (!isSupabaseConfigured()) return { ok: false, reason: "OFFLINE" };
    const sb = getSupabase();
    if (!sb) return { ok: false, reason: "NO_SUPABASE" };
    const { data, error } = await sb.rpc("jovatax_admin_grant_plan", {
      p_target_user_id: targetUserId,
      p_plan: plan || "pro_plus",
      p_reason: reason || null,
    });
    if (error) {
      const msg = error.message || String(error);
      if (/forbidden/i.test(msg)) return { ok: false, reason: "FORBIDDEN", error: msg };
      if (/not_beta_member/i.test(msg)) return { ok: false, reason: "NOT_BETA_MEMBER", error: msg };
      if (/target_not_active/i.test(msg)) return { ok: false, reason: "NOT_ACTIVE", error: msg };
      if (/mollie_plan_protected/i.test(msg)) return { ok: false, reason: "MOLLIE_PROTECTED", error: msg };
      return { ok: false, error: msg };
    }
    return {
      ok: true,
      plan: data?.plan || plan,
      source: "admin",
      testAccess: true,
      paid: false,
      grantId: data?.grantId || data?.grant_id || null,
      targetUserId,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * @param {{ targetUserId: string, reason?: string | null }} args
 */
export async function revokeBetaTestPlan({ targetUserId, reason = null }) {
  try {
    const { getSupabase, isSupabaseConfigured } = await import("../lib/supabase.js");
    if (!isSupabaseConfigured()) return { ok: false, reason: "OFFLINE" };
    const sb = getSupabase();
    if (!sb) return { ok: false, reason: "NO_SUPABASE" };
    const { data, error } = await sb.rpc("jovatax_admin_revoke_plan", {
      p_target_user_id: targetUserId,
      p_reason: reason || null,
    });
    if (error) {
      const msg = error.message || String(error);
      if (/forbidden/i.test(msg)) return { ok: false, reason: "FORBIDDEN", error: msg };
      if (/mollie_plan_protected/i.test(msg)) return { ok: false, reason: "MOLLIE_PROTECTED", error: msg };
      return { ok: false, error: msg };
    }
    return {
      ok: true,
      plan: data?.plan || "essentiel",
      source: data?.source || "default",
      testAccess: false,
      paid: false,
      targetUserId,
      already: data?.already === true,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Messages UI honnêtes pour l’admin. */
export const ADMIN_PLAN_GRANT_MESSAGES = /** @type {const} */ ({
  GRANT_OK: "Pro test bêta accordé — aucun paiement Mollie.",
  REVOKE_OK: "Accès test retiré — compte et données métier intacts.",
  FORBIDDEN: "Réservé à l’admin bêta.",
  NOT_ACTIVE: "Cible hors bêta ACTIVE — grant refusé.",
  MOLLIE_PROTECTED: "Abonnement Mollie réel — non modifié par le grant test.",
  OFFLINE: "Serveur indisponible — grant impossible hors-ligne.",
});
