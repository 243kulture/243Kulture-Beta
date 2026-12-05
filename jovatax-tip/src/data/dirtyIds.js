// @ts-check
/**
 * Dirty-ID helpers for multi-collection sync.
 * Never clear the whole dirty set after one collection confirms —
 * that would let Realtime overwrite pending edits in other collections.
 */

/**
 * Mark collection items dirty and return a sync snapshot (id → generation).
 * Re-marking the same id bumps its generation so an in-flight sync won't clear it.
 *
 * @param {Set<string>} dirtySet
 * @param {Map<string, number>} generations
 * @param {any[]} items
 * @returns {Map<string, number>}
 */
export function markCollectionDirty(dirtySet, generations, items) {
  /** @type {Map<string, number>} */
  const snapshot = new Map();
  for (const item of items || []) {
    if (item?.id == null) continue;
    const id = String(item.id);
    dirtySet.add(id);
    const next = (generations.get(id) || 0) + 1;
    generations.set(id, next);
    snapshot.set(id, next);
  }
  return snapshot;
}

/**
 * After a collection sync is server-confirmed, remove only IDs from that
 * collection whose dirty generation still matches the sync snapshot.
 * - Other collections' dirty IDs are untouched (not in snapshot).
 * - IDs re-dirtied during the in-flight sync keep their dirty mark.
 * - Failed / unconfirmed syncs should not call this (caller gate).
 *
 * @param {Set<string>} dirtySet
 * @param {Map<string, number>} generations
 * @param {Map<string, number>|Iterable<string>|null|undefined} snapshotOrIds
 */
export function clearConfirmedDirtyIds(dirtySet, generations, snapshotOrIds) {
  if (!snapshotOrIds) return;
  if (snapshotOrIds instanceof Map) {
    for (const [id, gen] of snapshotOrIds) {
      if (generations.get(id) !== gen) continue;
      dirtySet.delete(id);
      generations.delete(id);
    }
    return;
  }
  for (const raw of snapshotOrIds) {
    const id = String(raw);
    dirtySet.delete(id);
    generations.delete(id);
  }
}

/**
 * Simulate concurrent multi-collection dirty lifecycle (for unit tests / docs).
 * @param {{ invoices?: any[], expenses?: any[], documents?: any[] }} collections
 */
export function createDirtyTracker() {
  const dirtySet = new Set();
  const generations = new Map();
  return {
    dirtySet,
    generations,
    /** @param {any[]} items */
    mark(items) {
      return markCollectionDirty(dirtySet, generations, items);
    },
    /**
     * @param {Map<string, number>} snapshot
     * @param {{ confirmed?: boolean }} [result]
     */
    confirm(snapshot, result = { confirmed: true }) {
      if (result?.confirmed) clearConfirmedDirtyIds(dirtySet, generations, snapshot);
    },
    /** @param {string} id */
    has(id) {
      return dirtySet.has(String(id));
    },
  };
}
