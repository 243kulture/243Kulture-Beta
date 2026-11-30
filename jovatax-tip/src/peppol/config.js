// @ts-check

/**
 * Configuration Peppol côté client — **aucun secret AP**.
 * L'émission réelle passe par les Edge Functions Supabase.
 */
export function isPeppolEdgeEnabled() {
  /** @type {Record<string, string | undefined>} */
  const env = typeof import.meta !== "undefined" ? /** @type {any} */ (import.meta).env || {} : {};
  return env.VITE_PEPPOL_EDGE_ENABLED === "true";
}

/** @deprecated utilise isPeppolEdgeEnabled — compat alertes */
export function isPeppolOperational() {
  return isPeppolEdgeEnabled();
}

/** @returns {{ ready: boolean, missing: string[] }} */
export function peppolReadiness() {
  const missing = [];
  if (!isPeppolEdgeEnabled()) missing.push("VITE_PEPPOL_EDGE_ENABLED=true (fonctions Edge déployées)");
  return { ready: missing.length === 0, missing };
}

export function getPeppolConfig() {
  return { edgeEnabled: isPeppolEdgeEnabled() };
}
