// @ts-check
/**
 * What’s New — afficher après absence, dismiss + last_seen_version (prefs JSONB).
 * Ne bloque jamais les ops comptables.
 */
import { APP_VERSION, compareSemver } from "./appVersion.js";

const WEEKS_AWAY_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * @param {{
 *   preferences?: Record<string, any>|null,
 *   policyChangelog?: any[],
 *   now?: number,
 * }} args
 */
export function shouldShowWhatsNew({ preferences, policyChangelog = [], now = Date.now() }) {
  const prefs = preferences && typeof preferences === "object" ? preferences : {};
  const lastSeen = prefs.lastSeenVersion || prefs.last_seen_version || null;
  const dismissed = prefs.whatsNewDismissedVersion || prefs.whats_new_dismissed_version || null;
  const lastActiveAt = Date.parse(prefs.lastActiveAt || prefs.last_active_at || 0) || 0;

  if (dismissed && compareSemver(dismissed, APP_VERSION) >= 0) {
    return { show: false, reason: "dismissed" };
  }
  if (lastSeen && compareSemver(lastSeen, APP_VERSION) >= 0) {
    return { show: false, reason: "already_seen" };
  }

  const awayLongEnough = !lastActiveAt || now - lastActiveAt >= WEEKS_AWAY_MS;
  const versionBump = !lastSeen || compareSemver(lastSeen, APP_VERSION) < 0;
  const hasEntries = Array.isArray(policyChangelog) && policyChangelog.length > 0;

  if (versionBump && (awayLongEnough || hasEntries)) {
    return {
      show: true,
      reason: awayLongEnough ? "weeks_away" : "changelog",
      entries: hasEntries
        ? policyChangelog
        : [
            { type: "fix", text: "Synchronisation multi-appareil plus fiable." },
            { type: "fix", text: "Sauvegardes confirmées côté serveur (plus de faux « enregistré »)." },
            { type: "feature", text: "Indicateur de sync et reprise hors-ligne." },
          ],
    };
  }
  return { show: false, reason: "not_due" };
}

/**
 * Patch prefs après dismiss / mark-seen / touch activité.
 * @param {Record<string, any>} preferences
 * @param {{ dismiss?: boolean, markSeen?: boolean, touchActive?: boolean }} [opts]
 */
export function patchWhatsNewPrefs(preferences, opts = {}) {
  const base = preferences && typeof preferences === "object" ? { ...preferences } : {};
  if (opts.touchActive !== false) {
    base.lastActiveAt = new Date().toISOString();
  }
  if (opts.markSeen || opts.dismiss) {
    base.lastSeenVersion = APP_VERSION;
  }
  if (opts.dismiss) {
    base.whatsNewDismissedVersion = APP_VERSION;
  }
  return base;
}
