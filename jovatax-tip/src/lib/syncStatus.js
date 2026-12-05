// @ts-check
/**
 * État sync global (indicateurs UI). « saved » uniquement après confirm serveur.
 */

/** @typedef {'idle'|'saving'|'saved'|'error'|'offline'|'reconnecting'} SyncPhase */

/** @type {Set<(s: { phase: SyncPhase, detail?: any, at: string }) => void>} */
const listeners = new Set();

/** @type {{ phase: SyncPhase, detail?: any, at: string }} */
let state = { phase: "idle", at: new Date().toISOString() };

export function getSyncStatus() {
  return state;
}

/**
 * @param {SyncPhase} phase
 * @param {any} [detail]
 */
export function setSyncStatus(phase, detail) {
  // Garde : ne jamais marquer saved si detail.confirmed === false
  if (phase === "saved" && detail && detail.confirmed === false) {
    phase = "error";
  }
  state = { phase, detail, at: new Date().toISOString() };
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {
      /* ignore */
    }
  }
}

/** @param {(s: typeof state) => void} fn */
export function subscribeSyncStatus(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Adapter pour syncEntity onPhase.
 * @param {SyncPhase} phase
 * @param {any} [detail]
 */
export function reportEntityPhase(phase, detail) {
  if (phase === "saved") {
    setSyncStatus("saved", { ...detail, confirmed: true });
    return;
  }
  setSyncStatus(phase, detail);
}
