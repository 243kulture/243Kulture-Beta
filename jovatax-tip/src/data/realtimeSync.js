// @ts-check
import { getSupabase } from "../lib/supabase.js";
import { mergeRemoteEntity } from "./syncDiff.js";
import { setSyncStatus } from "../lib/syncStatus.js";

/**
 * Abonnements Realtime multi-device (RLS-respecting — filtre user_id).
 * Ne pas élargir permissions : channel privé + filter auth.uid path.
 *
 * @param {string} userId
 * @param {{
 *   onProfile?: (row: any) => void,
 *   onInvoice?: (row: { id: string, payload: any }, event: string) => void,
 *   onExpense?: (row: { id: string, payload: any }, event: string) => void,
 *   onDocument?: (row: { id: string, payload: any }, event: string) => void,
 *   onStatus?: (phase: string, detail?: any) => void,
 * }} handlers
 */
export function subscribeWorkspaceRealtime(userId, handlers = {}) {
  const sb = getSupabase();
  if (!sb || !userId) {
    return { unsubscribe: () => {}, active: false };
  }

  const channel = sb
    .channel(`jovatax-ws:${userId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "jovatax_profiles", filter: `user_id=eq.${userId}` },
      (payload) => {
        handlers.onProfile?.(payload.new);
        handlers.onStatus?.("saved", { source: "realtime", table: "jovatax_profiles" });
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "jovatax_invoices", filter: `user_id=eq.${userId}` },
      (payload) => {
        const row = payload.new || payload.old;
        if (!row) return;
        handlers.onInvoice?.({ id: String(row.id), payload: row.payload || {} }, payload.eventType);
        handlers.onStatus?.("saved", { source: "realtime", table: "jovatax_invoices" });
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "jovatax_expenses", filter: `user_id=eq.${userId}` },
      (payload) => {
        const row = payload.new || payload.old;
        if (!row) return;
        handlers.onExpense?.({ id: String(row.id), payload: row.payload || {} }, payload.eventType);
        handlers.onStatus?.("saved", { source: "realtime", table: "jovatax_expenses" });
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "jovatax_documents", filter: `user_id=eq.${userId}` },
      (payload) => {
        const row = payload.new || payload.old;
        if (!row) return;
        handlers.onDocument?.({ id: String(row.id), payload: row.payload || {} }, payload.eventType);
        handlers.onStatus?.("saved", { source: "realtime", table: "jovatax_documents" });
      }
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setSyncStatus("saved", { realtime: true, confirmed: true });
        handlers.onStatus?.("reconnecting", { realtime: status });
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setSyncStatus("error", { realtime: status });
        handlers.onStatus?.("error", { realtime: status });
      } else if (status === "CLOSED") {
        setSyncStatus("offline", { realtime: status });
      }
    });

  return {
    active: true,
    unsubscribe: () => {
      try {
        void sb.removeChannel(channel);
      } catch {
        /* ignore */
      }
    },
  };
}

/**
 * Applique un row remote sur une liste React (helper pur + dirty set).
 */
export function applyRealtimeListUpdate(prev, row, eventType, dirtyIds) {
  if (eventType === "DELETE") {
    return (prev || []).filter((x) => String(x?.id) !== String(row.id));
  }
  return mergeRemoteEntity(prev || [], row, dirtyIds);
}
