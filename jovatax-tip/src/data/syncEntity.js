// @ts-check
import { getSupabase } from "../lib/supabase.js";
import { planEntitySync } from "./syncDiff.js";
import { enqueueOfflineWrite, flushOfflineQueue } from "../lib/offlineQueue.js";

/**
 * @typedef {'idle'|'saving'|'saved'|'error'|'offline'|'reconnecting'} SyncPhase
 */

/**
 * @param {string} table
 * @param {string} userId
 * @param {any[]} items
 * @param {{ allowEmptyClear?: boolean, hardDeleteIds?: string[], upsertOnly?: boolean, onPhase?: (p: SyncPhase, detail?: any) => void }} [opts]
 */
export async function syncEntityCollection(table, userId, items, opts = {}) {
  const sb = getSupabase();
  const onPhase = opts.onPhase || (() => {});
  const queuedOpts = {
    allowEmptyClear: !!opts.allowEmptyClear,
    hardDeleteIds: opts.hardDeleteIds || [],
    upsertOnly: !!opts.upsertOnly,
  };

  if (!sb) {
    onPhase("offline", { reason: "no_supabase" });
    enqueueOfflineWrite({ kind: "entity_sync", table, userId, items, opts: queuedOpts });
    return { ok: false, offline: true, confirmed: false };
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    onPhase("offline");
    enqueueOfflineWrite({ kind: "entity_sync", table, userId, items, opts: queuedOpts });
    return { ok: false, offline: true, confirmed: false };
  }

  onPhase("saving");
  try {
    const { data: remoteRows, error: fetchErr } = await sb
      .from(table)
      .select("id,payload,updated_at")
      .eq("user_id", userId);
    if (fetchErr) throw fetchErr;

    const plan = planEntitySync({
      localItems: items,
      remoteRows: remoteRows || [],
      allowEmptyClear: !!opts.allowEmptyClear,
      hardDeleteIds: opts.hardDeleteIds || [],
      upsertOnly: !!opts.upsertOnly,
    });

    if (plan.protectedEmpty) {
      // Confirmé : rien écrit, rien détruit
      onPhase("saved", { protectedEmpty: true });
      return { ok: true, confirmed: true, protectedEmpty: true, plan };
    }

    const now = new Date().toISOString();
    const rows = [...plan.upserts, ...plan.softArchives.map((s) => s.payload)].map((p) => ({
      user_id: userId,
      id: String(p.id),
      payload: p,
      updated_at: now,
    }));

    if (rows.length) {
      const { error: upErr } = await sb.from(table).upsert(rows, { onConflict: "user_id,id" });
      if (upErr) throw upErr;
    }

    for (const id of plan.hardDeletes) {
      const { error: delErr } = await sb.from(table).delete().eq("user_id", userId).eq("id", id);
      if (delErr) throw delErr;
    }

    // Confirm serveur seulement après upsert/delete réussis
    onPhase("saved", { upserts: plan.upserts.length, softArchives: plan.softArchives.length, hardDeletes: plan.hardDeletes.length });
    return { ok: true, confirmed: true, plan };
  } catch (err) {
    onPhase("error", { message: err?.message || String(err) });
    enqueueOfflineWrite({ kind: "entity_sync", table, userId, items, opts: queuedOpts });
    return { ok: false, confirmed: false, error: err };
  }
}

/** @param {string} userId @param {any[]} items @param {any} [opts] */
export function syncInvoices(userId, items, opts) {
  return syncEntityCollection("jovatax_invoices", userId, items, opts);
}

/** @param {string} userId @param {any[]} items @param {any} [opts] */
export function syncExpenses(userId, items, opts) {
  return syncEntityCollection("jovatax_expenses", userId, items, opts);
}

/** @param {string} userId @param {any[]} items @param {any} [opts] */
export function syncDocuments(userId, items, opts) {
  return syncEntityCollection("jovatax_documents", userId, items, opts);
}

/**
 * Rejoue la file offline (idempotent via upsert).
 * @param {{ onPhase?: Function }} [opts]
 */
export async function resumeOfflineSync(opts = {}) {
  const onPhase = opts.onPhase || (() => {});
  onPhase("reconnecting");
  const result = await flushOfflineQueue(async (job) => {
    if (job.kind !== "entity_sync") return;
    await syncEntityCollection(job.table, job.userId, job.items, {
      allowEmptyClear: !!job.opts?.allowEmptyClear,
      hardDeleteIds: job.opts?.hardDeleteIds || [],
      upsertOnly: !!job.opts?.upsertOnly,
      // éviter re-enqueue en cascade : onPhase no-op pendant flush interne
      onPhase: () => {},
    });
  });
  onPhase(result.remaining ? "offline" : "saved", result);
  return result;
}
