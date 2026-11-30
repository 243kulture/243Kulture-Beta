// @ts-check
import { createClient } from "@supabase/supabase-js";
import { getAuthClientOptions } from "./authStorage.js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** @type {import("@supabase/supabase-js").SupabaseClient | null} */
let client = null;

/** @type {Promise<import("@supabase/supabase-js").SupabaseClient | null> | null} */
let clientPromise = null;

/** Connexion Supabase configurée (URL + clé publishable). */
export function isSupabaseConfigured() {
  return Boolean(url && key);
}

/**
 * Client Supabase singleton (synchrone, options Auth Web par défaut).
 * Sur shell natif, préférer `getSupabaseAsync()` au démarrage pour Preferences.
 * @returns {import("@supabase/supabase-js").SupabaseClient | null}
 */
export function getSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (!client) {
    client = createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    });
  }
  return client;
}

/**
 * Initialise / retourne le client avec stockage adapté (Preferences sur Capacitor).
 * @returns {Promise<import("@supabase/supabase-js").SupabaseClient | null>}
 */
export async function getSupabaseAsync() {
  if (!isSupabaseConfigured()) return null;
  if (client && !clientPromise) return client;
  if (!clientPromise) {
    clientPromise = (async () => {
      const opts = await getAuthClientOptions();
      client = createClient(url, key, opts);
      return client;
    })();
  }
  return clientPromise;
}
