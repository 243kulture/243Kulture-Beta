// @ts-check
/**
 * Preferences patch helpers — avoid spreading stale workspaceBoot.preferences
 * over newer server keys (pendingAppointment, What’s New, billing, …).
 * Server merge in upsertProfile is `{ ...base.preferences, ...patch }`.
 *
 * Concurrent upsertProfile calls still race at the JSONB column (read-modify-write);
 * minimal patches shrink clobber surface but do not make merges atomic. See
 * demonstratePreferencesRmwRace and tip docs.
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
 * Minimal billing write — never re-spreads workspaceBoot.preferences.
 * Preserves pendingAppointment / What’s New / realEstate / clients via server merge.
 *
 * @param {any} billing
 * @returns {{ billing: any }}
 */
export function buildBillingPrefsPatch(billing) {
  return { billing };
}

/**
 * Tip save path used by Independance + Simplifie billing UI.
 * Guarantees the upsert payload preferences object contains only `billing`.
 *
 * @param {(userId: string, patch: { preferences: Record<string, any> }) => Promise<any>|any} upsertProfile
 * @param {string} userId
 * @param {any} billing
 */
export async function persistBillingPreferences(upsertProfile, userId, billing) {
  if (!upsertProfile || !userId) return;
  await upsertProfile(userId, { preferences: buildBillingPrefsPatch(billing) });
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

/**
 * Models the tip-visible JSONB RMW race of upsertProfile:
 * two concurrent writers that each read the same base, then write
 * `{ ...base, ...patch }` — the last write wins the whole preferences object.
 *
 * Minimal patches reduce which keys each write touches, but if writer B's
 * read happened before writer A's commit, B's write still replaces the column
 * from the stale base and drops A's patch-only keys.
 *
 * This is NOT fixed tip-side. Safe server approaches (not applied here):
 * - SQL `preferences = COALESCE(preferences,'{}'::jsonb) || patch::jsonb`
 * - RPC / trigger that merges jsonb atomically
 * - optimistic concurrency on `updated_at` with retry
 *
 * @param {Record<string, any>} basePrefs shared read snapshot
 * @param {Record<string, any>} patchA
 * @param {Record<string, any>} patchB
 */
export function demonstratePreferencesRmwRace(basePrefs, patchA, patchB) {
  const afterA = mergePreferencesPatch(basePrefs, patchA);
  // B still merges against the pre-A base (stale read), then overwrites the column.
  const afterBLast = mergePreferencesPatch(basePrefs, patchB);
  const keysLostFromA = Object.keys(patchA).filter(
    (k) =>
      !(k in patchB) &&
      JSON.stringify(afterA[k]) !== JSON.stringify(afterBLast[k])
  );
  return {
    afterA,
    afterBLast,
    keysLostFromA,
    raceEliminated: false,
  };
}
