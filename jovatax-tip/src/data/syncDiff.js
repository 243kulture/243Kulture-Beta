// @ts-check
/**
 * Diff / upsert sûr pour collections payload (invoices, expenses, documents).
 * Jamais delete-all+insert. Soft-archive traçable pour suppressions.
 */

/**
 * @param {any} item
 * @returns {string|null}
 */
export function entityId(item) {
  if (!item || item.id == null) return null;
  return String(item.id);
}

/**
 * @param {any} a
 * @param {any} b
 * @returns {number} >0 si a plus récent
 */
export function compareUpdatedAt(a, b) {
  const ta = Date.parse(a?.updatedAt || a?.updated_at || a?.archivedAt || 0) || 0;
  const tb = Date.parse(b?.updatedAt || b?.updated_at || b?.archivedAt || 0) || 0;
  return ta - tb;
}

/**
 * Planifie upserts + soft-archives à partir du local et du remote.
 * @param {{ localItems: any[], remoteRows: { id: string, payload: any, updated_at?: string }[], allowEmptyClear?: boolean, hardDeleteIds?: string[], upsertOnly?: boolean }} args
 */
export function planEntitySync({ localItems, remoteRows, allowEmptyClear = false, hardDeleteIds = [], upsertOnly = false }) {
  const local = Array.isArray(localItems) ? localItems : [];
  const remote = Array.isArray(remoteRows) ? remoteRows : [];
  const hard = new Set((hardDeleteIds || []).map(String));

  const localById = new Map();
  for (const item of local) {
    const id = entityId(item);
    if (!id) continue;
    localById.set(id, { ...item, id, archived: !!item.archived });
  }

  const remoteById = new Map();
  for (const row of remote) {
    const id = String(row.id);
    remoteById.set(id, {
      id,
      payload: row.payload && typeof row.payload === "object" ? row.payload : {},
      updated_at: row.updated_at,
    });
  }

  /** @type {any[]} */
  const upserts = [];
  /** @type {{ id: string, payload: any }[]} */
  const softArchives = [];
  /** @type {string[]} */
  const hardDeletes = [];
  /** @type {string[]} */
  const skippedConflicts = [];

  for (const [id, item] of localById) {
    const rem = remoteById.get(id);
    const stamped = {
      ...item,
      id,
      updatedAt: item.updatedAt || new Date().toISOString(),
    };
    if (!rem) {
      upserts.push(stamped);
      continue;
    }
    const remotePayload = { ...rem.payload, updated_at: rem.updated_at };
    // Si remote plus récent et local non marqué dirty → ne pas écraser (anti multi-device wipe)
    if (item._localDirty !== true && compareUpdatedAt(remotePayload, stamped) > 0) {
      skippedConflicts.push(id);
      continue;
    }
    upserts.push(stamped);
  }

  // Demo load / upsert-only : never soft-archive or hard-delete remotes absent from local
  if (upsertOnly) {
    return { upserts, softArchives, hardDeletes: [], skippedConflicts, protectedEmpty: false, upsertOnly: true };
  }

  // Garde-fou : liste locale vide sans flag = ne rien supprimer (évite wipe partiel race)
  if (localById.size === 0 && !allowEmptyClear) {
    return { upserts, softArchives, hardDeletes, skippedConflicts, protectedEmpty: true };
  }

  const emptyClear = allowEmptyClear && localById.size === 0;

  for (const [id, rem] of remoteById) {
    if (localById.has(id)) continue;
    if (hard.has(id)) {
      hardDeletes.push(id);
      continue;
    }
    if (rem.payload?.archived) continue;
    softArchives.push({
      id,
      payload: {
        ...rem.payload,
        id,
        archived: true,
        archivedAt: rem.payload?.archivedAt || new Date().toISOString(),
        deletedTrace: emptyClear ? "sync_diff_empty_clear" : "sync_diff_soft_archive",
        updatedAt: new Date().toISOString(),
      },
    });
  }

  return { upserts, softArchives, hardDeletes, skippedConflicts, protectedEmpty: false };
}

/**
 * Fusionne un événement remote dans une liste locale (anti-doublons, LWW si pas dirty).
 * @param {any[]} localItems
 * @param {{ id: string, payload: any }} remoteRow
 * @param {Set<string>} [dirtyIds]
 */
export function mergeRemoteEntity(localItems, remoteRow, dirtyIds = new Set()) {
  const id = String(remoteRow.id);
  const list = Array.isArray(localItems) ? [...localItems] : [];
  const idx = list.findIndex((x) => String(x?.id) === id);
  const payload = remoteRow.payload && typeof remoteRow.payload === "object" ? { ...remoteRow.payload, id } : { id };

  if (payload.archived) {
    if (idx >= 0 && !dirtyIds.has(id)) list.splice(idx, 1);
    return list;
  }

  if (idx < 0) {
    list.push(payload);
    return list;
  }

  if (dirtyIds.has(id)) return list;
  if (compareUpdatedAt(payload, list[idx]) >= 0) {
    list[idx] = payload;
  }
  return list;
}

/**
 * Déduplique par id (garde le plus récent).
 * @param {any[]} items
 */
export function dedupeById(items) {
  const map = new Map();
  for (const item of items || []) {
    const id = entityId(item);
    if (!id) continue;
    const prev = map.get(id);
    if (!prev || compareUpdatedAt(item, prev) >= 0) map.set(id, { ...item, id });
  }
  return Array.from(map.values());
}
