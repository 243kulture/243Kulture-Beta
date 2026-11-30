/**
 * Server-backed user preferences (theme, community, notifications display).
 * Falls back to localStorage when columns/RPC are not yet applied live.
 */

import { persistThemeLocal, resolveThemeMode, THEME_STORAGE_KEY } from "./theme.js";
import { persistLangLocal, resolveLang } from "../i18n/index.js";

export const PREFS_LOCAL_KEY = "243kulture_user_settings_v1";
export const WHATS_NEW_SEEN_LOCAL_KEY = "243kulture_whats_new_seen";

export const DEFAULT_USER_SETTINGS = Object.freeze({
  theme: "dark",
  notification_prefs: {
    dm: true,
    interest: true,
    reengage: false,
  },
  community_prefs: {
    feed_default: "abonnements",
    show_reposts: true,
  },
  display: {
    reduce_motion: false,
  },
});

function storage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function readLocalUserSettings() {
  try {
    const raw = storage()?.getItem(PREFS_LOCAL_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS, theme: resolveThemeMode(storage()?.getItem(THEME_STORAGE_KEY)) };
    const parsed = JSON.parse(raw);
    return mergeSettings(DEFAULT_USER_SETTINGS, parsed);
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function writeLocalUserSettings(settings) {
  const next = mergeSettings(DEFAULT_USER_SETTINGS, settings || {});
  try {
    storage()?.setItem(PREFS_LOCAL_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  if (next.theme) persistThemeLocal(next.theme);
  return next;
}

export function mergeSettings(base, patch) {
  const a = base && typeof base === "object" ? base : {};
  const b = patch && typeof patch === "object" ? patch : {};
  return {
    ...a,
    ...b,
    theme: resolveThemeMode(b.theme ?? a.theme),
    notification_prefs: { ...(a.notification_prefs || {}), ...(b.notification_prefs || {}) },
    community_prefs: { ...(a.community_prefs || {}), ...(b.community_prefs || {}) },
    display: { ...(a.display || {}), ...(b.display || {}) },
  };
}

/** Extract settings from a profiles row (supports missing columns). */
export function settingsFromProfile(profile) {
  if (!profile || typeof profile !== "object") return readLocalUserSettings();
  const fromJson = profile.user_settings && typeof profile.user_settings === "object"
    ? profile.user_settings
    : {};
  const merged = mergeSettings(DEFAULT_USER_SETTINGS, fromJson);
  if (profile.language) {
    /* language stays on profiles.language — mirror into local only */
  }
  if (!fromJson.theme && typeof localStorage !== "undefined") {
    merged.theme = resolveThemeMode(localStorage.getItem(THEME_STORAGE_KEY));
  }
  return merged;
}

/**
 * Persist patch locally always; try RPC merge_user_settings then column update.
 * Never throws — returns { ok, settings, mode: 'rpc'|'update'|'local' }.
 */
export async function syncUserSettingsPatch({ supabase, userId, patch }) {
  const local = writeLocalUserSettings(mergeSettings(readLocalUserSettings(), patch || {}));
  if (!supabase || !userId || String(userId).startsWith("demo-")) {
    return { ok: true, settings: local, mode: "local" };
  }

  try {
    const { data, error } = await supabase.rpc("merge_user_settings", { p_patch: patch || {} });
    if (!error && data) {
      const next = writeLocalUserSettings(mergeSettings(local, data));
      return { ok: true, settings: next, mode: "rpc" };
    }
  } catch {
    /* RPC missing — fall through */
  }

  try {
    const nextSettings = mergeSettings(local, patch || {});
    const { error } = await supabase
      .from("profiles")
      .update({ user_settings: nextSettings })
      .eq("id", userId);
    if (!error) {
      writeLocalUserSettings(nextSettings);
      return { ok: true, settings: nextSettings, mode: "update" };
    }
  } catch {
    /* column missing */
  }

  return { ok: true, settings: local, mode: "local" };
}

export async function applyProfilePrefsToDevice(profile, { setAppearance, applyTheme, setLang } = {}) {
  const settings = settingsFromProfile(profile);
  writeLocalUserSettings(settings);
  if (settings.theme && setAppearance) {
    setAppearance(settings.theme);
    applyTheme?.(settings.theme);
  }
  if (profile?.language && setLang) {
    const lang = resolveLang(profile.language);
    if (lang) {
      setLang(lang);
      persistLangLocal(lang);
    }
  }
  return settings;
}

export function readLocalWhatsNewSeen() {
  try {
    return storage()?.getItem(WHATS_NEW_SEEN_LOCAL_KEY) || "";
  } catch {
    return "";
  }
}

export function writeLocalWhatsNewSeen(version) {
  try {
    storage()?.setItem(WHATS_NEW_SEEN_LOCAL_KEY, String(version || ""));
  } catch {
    /* ignore */
  }
}

export async function markWhatsNewSeen({ supabase, userId, version }) {
  writeLocalWhatsNewSeen(version);
  if (!supabase || !userId || String(userId).startsWith("demo-")) {
    return { ok: true, mode: "local" };
  }
  try {
    const { error } = await supabase.rpc("mark_whats_new_seen", { p_version: version });
    if (!error) return { ok: true, mode: "rpc" };
  } catch {
    /* missing */
  }
  try {
    const { error } = await supabase
      .from("profiles")
      .update({ whats_new_seen_version: version })
      .eq("id", userId);
    if (!error) return { ok: true, mode: "update" };
  } catch {
    /* missing column */
  }
  return { ok: true, mode: "local" };
}
