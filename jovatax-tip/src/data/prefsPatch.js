// @ts-check
/**
 * Preferences patch helpers — avoid spreading stale workspaceBoot.preferences
 * over newer server keys (pendingAppointment, What’s New, billing, …).
 * Server merge in upsertProfile is `{ ...base.preferences, ...patch }`.
 */

/**
 * Minimal debounce patch for immobilier + clients.
 * Does NOT include pendingAppointment / whatsNew / billing from boot state.
 *
 * @param {{ biens: any[], clients?: any[] }} args
 * @returns {Record<string, any>}
 */
export function buildBiensClientsPrefsPatch({ biens, clients }) {
  /** @type {Record<string, any>} */
  const patch = { realEstate: { biens: Array.isArray(biens) ? biens : [] } };
  if (clients !== undefined) {
    patch.clients = Array.isArray(clients) ? clients : [];
  }
  return patch;
}

/**
 * Minimal pendingAppointment write (confirm or cancel RDV).
 * @param {any|null} pendingAppointment
 */
export function buildPendingAppointmentPrefsPatch(pendingAppointment) {
  return { pendingAppointment: pendingAppointment ?? null };
}

/**
 * Mirrors upsertProfile preferences merge (server-side).
 * @param {Record<string, any>|null|undefined} basePrefs
 * @param {Record<string, any>|null|undefined} patch
 */
export function mergePreferencesPatch(basePrefs, patch) {
  const base = basePrefs && typeof basePrefs === "object" ? basePrefs : {};
  const next = patch && typeof patch === "object" ? patch : {};
  return { ...base, ...next };
}
