// @ts-check
import { AI_QUOTA_WINDOW_SECONDS, aiQuotaLimit, getPlanDef, normalizePlan } from "./planCatalog.js";
import { getSupabase } from "../lib/supabase.js";

/**
 * Un « échange » = message utilisateur accepté + réponse associée.
 * Comptage serveur uniquement — jamais navigateur seul.
 */

/**
 * Logique pure (tests + miroir client) — sliding window.
 * @param {{ createdAt: string|number|Date, status?: string }[]} exchanges
 * @param {string | null | undefined} plan
 * @param {Date} [now]
 * @param {number} [windowSeconds]
 */
export function computeQuotaStatus(exchanges, plan, now = new Date(), windowSeconds = AI_QUOTA_WINDOW_SECONDS) {
  const def = getPlanDef(plan);
  const limit = def.aiExchangeLimit;
  const windowMs = windowSeconds * 1000;
  const nowMs = now.getTime();
  const counted = (exchanges || []).filter((e) => {
    if (e.status && e.status !== "counted" && e.status !== "accepted") return false;
    const t = new Date(e.createdAt).getTime();
    return Number.isFinite(t) && nowMs - t < windowMs && nowMs - t >= 0;
  });
  counted.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  if (limit == null) {
    return {
      plan: normalizePlan(plan),
      limit: null,
      used: counted.length,
      remaining: null,
      unlimited: true,
      atLimit: false,
      resetsAt: null,
      windowSeconds,
      fairUse: true,
      message: "Pro+ : pas de quota artificiel — fair use et protection anti-abus appliqueront des seuils techniques.",
    };
  }

  const used = counted.length;
  const remaining = Math.max(0, limit - used);
  const atLimit = used >= limit;
  let resetsAt = null;
  if (counted.length) {
    const oldest = new Date(counted[0].createdAt).getTime();
    resetsAt = new Date(oldest + windowMs).toISOString();
  }

  return {
    plan: normalizePlan(plan),
    limit,
    used,
    remaining,
    unlimited: false,
    atLimit,
    resetsAt,
    windowSeconds,
    fairUse: false,
    message: atLimit
      ? `Limite atteinte (${limit} échanges / ${windowSeconds / 3600} h). L'historique est conservé — passe à une formule supérieure pour continuer.`
      : `${remaining} échange(s) restant(s) sur ${limit} (fenêtre ${windowSeconds / 3600} h).`,
  };
}

/**
 * Résiste au double-comptage : même idempotencyKey → un seul échange.
 * @param {{ id?: string, idempotencyKey: string, createdAt: string|number|Date, status?: string }[]} existing
 * @param {{ idempotencyKey: string, createdAt?: string|Date, status?: string, technicalError?: boolean, replay?: boolean }} event
 */
export function appendExchangeIdempotent(existing, event) {
  if (event.technicalError || event.replay) {
    return { exchanges: existing, counted: false, reason: event.technicalError ? "technical_error" : "replay" };
  }
  if (!event.idempotencyKey) {
    return { exchanges: existing, counted: false, reason: "missing_key" };
  }
  if (existing.some((e) => e.idempotencyKey === event.idempotencyKey)) {
    return { exchanges: existing, counted: false, reason: "duplicate" };
  }
  const row = {
    id: `ex-${event.idempotencyKey}`,
    idempotencyKey: event.idempotencyKey,
    createdAt: event.createdAt || new Date().toISOString(),
    status: "counted",
  };
  return { exchanges: [...existing, row], counted: true, reason: "accepted", exchange: row };
}

/**
 * Consomme un échange côté serveur (RPC). Fallback local uniquement hors persistance / tests.
 * @param {{ userId?: string, plan: string, idempotencyKey: string, messagePreview?: string, localExchanges?: any[], now?: Date, persistence?: boolean }} opts
 */
export async function consumeAiExchange(opts) {
  const plan = normalizePlan(opts.plan);
  const persistence = !!opts.persistence;
  const sb = getSupabase();

  if (persistence && sb && opts.userId) {
    const { data, error } = await sb.rpc("jovatax_consume_ai_exchange", {
      p_idempotency_key: opts.idempotencyKey,
      p_message_preview: (opts.messagePreview || "").slice(0, 200),
    });
    if (error) {
      const msg = error.message || "";
      if (msg.includes("QUOTA_EXCEEDED") || error.code === "P0001") {
        const status = await fetchAiQuotaStatus({ persistence: true });
        return { ok: false, counted: false, reason: "quota_exceeded", quota: status, upgradeSuggested: plan !== "pro_plus" };
      }
      // RPC indisponible : ne jamais compter en local en mode persistance (évite faux quotas)
      return { ok: false, counted: false, reason: "server_unavailable", error: msg };
    }
    return {
      ok: !!data?.ok,
      counted: !!data?.counted,
      reason: data?.reason || "accepted",
      quota: data?.quota,
      upgradeSuggested: !!data?.quota?.atLimit && plan !== "pro_plus",
      duplicate: data?.reason === "duplicate",
    };
  }

  // Mode local / tests — miroir déterministe
  const limit = aiQuotaLimit(plan);
  const local = opts.localExchanges || [];
  const appended = appendExchangeIdempotent(local, {
    idempotencyKey: opts.idempotencyKey,
    createdAt: opts.now || new Date(),
  });
  if (!appended.counted && appended.reason === "duplicate") {
    const quota = computeQuotaStatus(appended.exchanges, plan, opts.now);
    return { ok: true, counted: false, reason: "duplicate", quota, exchanges: appended.exchanges };
  }
  const next = appended.exchanges;
  const quotaBefore = computeQuotaStatus(local, plan, opts.now);
  if (limit != null && quotaBefore.atLimit) {
    return {
      ok: false,
      counted: false,
      reason: "quota_exceeded",
      quota: quotaBefore,
      exchanges: local,
      upgradeSuggested: true,
    };
  }
  const quota = computeQuotaStatus(next, plan, opts.now);
  return { ok: true, counted: true, reason: "accepted", quota, exchanges: next };
}

/** @param {{ persistence?: boolean }} [opts] */
export async function fetchAiQuotaStatus(opts = {}) {
  const sb = getSupabase();
  if (opts.persistence && sb) {
    const { data, error } = await sb.rpc("jovatax_ai_quota_status");
    if (!error && data) return { ...data, server: true };
  }
  return { plan: "essentiel", limit: 10, used: 0, remaining: 10, atLimit: false, unlimited: false, server: false };
}

/**
 * Protection anti-abus Pro+ (seuils techniques, pas un quota commercial).
 * @param {number} usedInWindow
 * @param {number} [softCap]
 */
export function proPlusAbuseGuard(usedInWindow, softCap = 400) {
  if (usedInWindow < softCap) {
    return { blocked: false, softCap, used: usedInWindow };
  }
  return {
    blocked: true,
    softCap,
    used: usedInWindow,
    reason: "ABUSE_PROTECTION",
    message: "Seuil technique anti-abus atteint. Contacte le support Jovatax — ce n'est pas un quota commercial Pro+.",
  };
}
