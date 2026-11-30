// @ts-check
/**
 * Mémorise uniquement l’email de connexion (pas le mot de passe).
 * Web → localStorage ; Capacitor → Preferences.
 * Le secret reste chez le password manager OS / navigateur (autofill).
 */
import { isNativeShell } from "../lib/platform.js";

export const REMEMBERED_EMAIL_KEY = "jovatax.remembered_login_email";
export const REMEMBER_FLAG_KEY = "jovatax.remember_login_email";

/**
 * @param {string} key
 * @returns {Promise<string | null>}
 */
async function storageGet(key) {
  if (isNativeShell()) {
    const { Preferences } = await import("@capacitor/preferences");
    const { value } = await Preferences.get({ key });
    return value ?? null;
  }
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(key);
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {Promise<void>}
 */
async function storageSet(key, value) {
  if (isNativeShell()) {
    const { Preferences } = await import("@capacitor/preferences");
    await Preferences.set({ key, value });
    return;
  }
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(key, value);
}

/**
 * @param {string} key
 * @returns {Promise<void>}
 */
async function storageRemove(key) {
  if (isNativeShell()) {
    const { Preferences } = await import("@capacitor/preferences");
    await Preferences.remove({ key });
    return;
  }
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(key);
}

/**
 * @returns {Promise<{ remember: boolean, email: string }>}
 */
export async function loadRememberedLogin() {
  try {
    const [flag, email] = await Promise.all([
      storageGet(REMEMBER_FLAG_KEY),
      storageGet(REMEMBERED_EMAIL_KEY),
    ]);
    const remember = flag === "1";
    const cleaned = remember && email ? String(email).trim() : "";
    return { remember: Boolean(cleaned), email: cleaned };
  } catch {
    return { remember: false, email: "" };
  }
}

/**
 * Persiste ou efface l’email mémorisé. Ne stocke jamais le mot de passe.
 * @param {{ remember: boolean, email: string }} opts
 * @returns {Promise<void>}
 */
export async function saveRememberedLogin({ remember, email }) {
  const cleaned = String(email || "").trim();
  if (!remember || !cleaned) {
    await Promise.all([storageRemove(REMEMBER_FLAG_KEY), storageRemove(REMEMBERED_EMAIL_KEY)]);
    return;
  }
  await Promise.all([
    storageSet(REMEMBER_FLAG_KEY, "1"),
    storageSet(REMEMBERED_EMAIL_KEY, cleaned),
  ]);
}
