// @ts-check
/**
 * Versioning client ↔ serveur (Phase 5).
 * Distingue Web/PWA (SW) vs native APK (store/sideload).
 */
import { getSupabase } from "./supabase.js";
import { isNativeShell, getRuntimePlatform } from "./platform.js";

/** Aligné package.json — bump tip only. */
export const APP_VERSION = "0.1.1";

/**
 * Compare semver simplifié (x.y.z). Retourne <0 si a<b, 0 égal, >0 si a>b.
 * @param {string} a
 * @param {string} b
 */
export function compareSemver(a, b) {
  const pa = String(a || "0")
    .split(".")
    .map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0")
    .split(".")
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * @typedef {{
 *   current_version: string,
 *   min_supported_version: string,
 *   published_at: string,
 *   availability: string,
 *   changelog: any[],
 *   severity: 'info'|'soft'|'force',
 *   platforms?: Record<string, boolean>,
 * }} AppVersionPolicy
 */

/**
 * Charge la policy serveur via RPC (pas d'élargissement SELECT table).
 * Fallback offline : compatible soft.
 * @returns {Promise<{ policy: AppVersionPolicy|null, decision: VersionDecision, source: string }>}
 */
export async function fetchAppVersionPolicy() {
  const sb = getSupabase();
  if (!sb) {
    return {
      policy: null,
      decision: decideVersionAction(null, APP_VERSION),
      source: "offline",
    };
  }
  try {
    const { data, error } = await sb.rpc("jovatax_get_app_version_policy");
    if (error) throw error;
    const policy = normalizePolicy(data);
    return { policy, decision: decideVersionAction(policy, APP_VERSION), source: "rpc" };
  } catch {
    // Table directe si RPC pas encore appliqué (tip draft) — peut échouer RLS ; soft continue
    try {
      const { data, error } = await sb
        .from("jovatax_app_version_policy")
        .select("*")
        .eq("id", "default")
        .maybeSingle();
      if (error) throw error;
      const policy = normalizePolicy(data);
      return { policy, decision: decideVersionAction(policy, APP_VERSION), source: "table" };
    } catch {
      return {
        policy: null,
        decision: decideVersionAction(null, APP_VERSION),
        source: "fallback",
      };
    }
  }
}

/** @param {any} raw */
function normalizePolicy(raw) {
  if (!raw || typeof raw !== "object") return null;
  const row = Array.isArray(raw) ? raw[0] : raw;
  if (!row) return null;
  return {
    current_version: String(row.current_version || APP_VERSION),
    min_supported_version: String(row.min_supported_version || "0.1.0"),
    published_at: row.published_at || new Date().toISOString(),
    availability: row.availability || "available",
    changelog: Array.isArray(row.changelog) ? row.changelog : [],
    severity: row.severity === "force" || row.severity === "soft" ? row.severity : "info",
    platforms: row.platforms && typeof row.platforms === "object" ? row.platforms : undefined,
  };
}

/**
 * @typedef {{ action: 'ok'|'soft'|'force'|'unavailable', reason: string, channel: 'web'|'native', appVersion: string, policy: AppVersionPolicy|null }} VersionDecision
 */

/**
 * @param {AppVersionPolicy|null} policy
 * @param {string} appVersion
 * @returns {VersionDecision}
 */
export function decideVersionAction(policy, appVersion = APP_VERSION) {
  const channel = isNativeShell() ? "native" : "web";
  const platform = getRuntimePlatform();
  if (!policy) {
    return { action: "ok", reason: "no_policy", channel, appVersion, policy: null };
  }
  if (policy.platforms) {
    const key = platform === "web" ? (typeof navigator !== "undefined" && "serviceWorker" in navigator ? "pwa" : "web") : platform;
    if (policy.platforms[key] === false || policy.platforms[channel] === false) {
      return { action: "unavailable", reason: "platform_disabled", channel, appVersion, policy };
    }
  }
  if (policy.availability === "maintenance") {
    return { action: "soft", reason: "maintenance", channel, appVersion, policy };
  }
  if (compareSemver(appVersion, policy.min_supported_version) < 0) {
    return { action: "force", reason: "below_min_supported", channel, appVersion, policy };
  }
  if (policy.severity === "force" && compareSemver(appVersion, policy.current_version) < 0) {
    return { action: "force", reason: "severity_force", channel, appVersion, policy };
  }
  if (compareSemver(appVersion, policy.current_version) < 0 || policy.severity === "soft") {
    return { action: "soft", reason: "update_available", channel, appVersion, policy };
  }
  return { action: "ok", reason: "current", channel, appVersion, policy };
}

/**
 * Message update selon canal (SW ≠ store).
 * @param {VersionDecision} decision
 */
export function updateChannelCopy(decision) {
  if (decision.channel === "native") {
    return {
      title: "Mise à jour requise",
      softTitle: "Nouvelle version disponible",
      body:
        decision.action === "force"
          ? "Cette version de l’app n’est plus compatible. Installe la dernière APK / mise à jour store pour continuer."
          : "Une nouvelle version Jovatax est disponible. Tu peux continuer — mets à jour quand tu peux (réinstall APK / store).",
      cta: "Compris",
    };
  }
  return {
    title: "Mise à jour requise",
    softTitle: "Nouvelle version disponible",
    body:
      decision.action === "force"
        ? "Cette version web n’est plus supportée. Recharge la page pour obtenir la dernière version (service worker network-first)."
        : "Une nouvelle version web est disponible. Tu peux continuer à travailler — recharge pour bénéficier des correctifs.",
    cta: decision.action === "force" ? "Recharger" : "Plus tard",
  };
}
