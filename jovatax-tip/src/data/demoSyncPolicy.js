// @ts-check
/**
 * Demo dataset sync policy.
 * - Loading examples must NOT soft-archive remote real rows missing from the demo set.
 * - Clearing examples is intentionally destructive and requires UI confirmation.
 */

/** Options for chargerExemples — upsert-only (no empty-clear / collateral archive of real rows). */
export function demoLoadSyncOpts(extra = {}) {
  return { ...extra, allowEmptyClear: false, upsertOnly: true };
}

/** Options for viderExemples — empty clear allowed only after explicit confirm. */
export function demoClearSyncOpts(extra = {}) {
  return { ...extra, allowEmptyClear: true, upsertOnly: false };
}

/**
 * Guard before destructive demo clear.
 * @param {() => boolean} [confirmFn] defaults to window.confirm when available
 * @returns {boolean}
 */
export function confirmDemoClear(confirmFn) {
  const ask =
    typeof confirmFn === "function"
      ? confirmFn
      : typeof window !== "undefined" && typeof window.confirm === "function"
        ? (msg) => window.confirm(msg)
        : () => false;
  return !!ask(
    "Effacer les exemples et synchroniser un dossier vide ? Les pièces distantes absentes localement seront archivées. Continuer ?"
  );
}
