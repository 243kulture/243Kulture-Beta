// @ts-check
/**
 * Stockage session Auth : localStorage (Web/PWA) ou Capacitor Preferences (iOS/Android).
 * Même projet Supabase — pas de secrets privés ici.
 */
import { isNativeShell } from "./platform.js";

/** @type {import("@supabase/supabase-js").SupportedStorage | undefined} */
let nativeStorage;

/**
 * @returns {Promise<import("@supabase/supabase-js").SupportedStorage | undefined>}
 */
async function getNativeStorage() {
  if (nativeStorage) return nativeStorage;
  if (!isNativeShell()) return undefined;
  const { Preferences } = await import("@capacitor/preferences");
  nativeStorage = {
    getItem: async (key) => {
      const { value } = await Preferences.get({ key });
      return value;
    },
    setItem: async (key, value) => {
      await Preferences.set({ key, value });
    },
    removeItem: async (key) => {
      await Preferences.remove({ key });
    },
  };
  return nativeStorage;
}

/**
 * Options Auth Supabase adaptées à la plateforme.
 * @returns {Promise<Record<string, unknown>>}
 */
export async function getAuthClientOptions() {
  const storage = await getNativeStorage();
  if (!storage) {
    return {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    };
  }
  return {
    auth: {
      storage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  };
}
