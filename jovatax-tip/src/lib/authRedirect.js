// @ts-check
/**
 * Redirect URLs for Auth recovery / magic links.
 * Must match Supabase Dashboard → Authentication → URL Configuration allowlist.
 * Never invent open redirects; prefer documented Capacitor deep link.
 */
import { isNativeShell } from "./platform.js";

/** Deep link already declared in AndroidManifest / Capacitor (jovatax://). */
export const JOVATAX_AUTH_CALLBACK = "jovatax://auth/callback";

/**
 * Redirect target for `resetPasswordForEmail`.
 * Native shell → Capacitor deep link. Web → current origin (dev or HTTPS host).
 * @returns {string}
 */
export function getPasswordRecoveryRedirectTo() {
  if (isNativeShell()) return JOVATAX_AUTH_CALLBACK;
  if (typeof window !== "undefined" && window.location?.origin) {
    const origin = window.location.origin;
    // Prefer explicit path so Dashboard allowlist can be path-scoped when desired.
    return `${origin}/auth/callback`;
  }
  // Fallback documented for APK-first beta when window is unavailable (SSR/tests).
  return JOVATAX_AUTH_CALLBACK;
}

/**
 * Allowlisted patterns humans must configure (no arbitrary hosts).
 * Site URL must NOT remain bare localhost for shared beta / APK recovery.
 * @returns {string[]}
 */
export function requiredAuthRedirectAllowlist() {
  return [
    JOVATAX_AUTH_CALLBACK,
    "jovatax://**",
    "http://127.0.0.1:4317/**",
    "http://127.0.0.1:4317/auth/callback",
    "http://127.0.0.1:43123/**",
    "http://127.0.0.1:43123/auth/callback",
  ];
}
