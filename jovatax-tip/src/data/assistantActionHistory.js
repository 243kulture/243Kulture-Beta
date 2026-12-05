// @ts-check
import { getSupabase } from "../lib/supabase.js";
import { recordAssistantActionLocal } from "../engine/chat/actionHistory.js";

/**
 * Persiste une action assistant (owner RLS). Fallback LOCAL sans Supabase.
 * @param {{ userId?: string | null, kind: string, phase?: string, payload?: object, result?: object, confidence?: string, reply?: any }} entry
 */
export async function persistAssistantAction(entry) {
  const local = recordAssistantActionLocal(entry);
  if (!entry.userId) return local;
  const sb = getSupabase();
  if (!sb) return local;
  const row = local.entry;
  const { data, error } = await sb
    .from("jovatax_assistant_action_history")
    .insert({
      user_id: entry.userId,
      kind: row.kind,
      phase: row.phase,
      payload: row.payload,
      result: row.result,
      confidence: row.confidence,
    })
    .select("id, created_at")
    .maybeSingle();
  if (error) return { status: "BLOCKED", reason: error.message, entry: row };
  return { status: "OK", entry: { ...row, id: data?.id, created_at: data?.created_at } };
}

/**
 * @param {string} userId
 * @param {number} [limit]
 */
export async function fetchAssistantActions(userId, limit = 40) {
  const sb = getSupabase();
  if (!sb) return { status: "LOCAL", actions: [] };
  const { data, error } = await sb
    .from("jovatax_assistant_action_history")
    .select("id, kind, phase, payload, result, confidence, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return { status: "BLOCKED", reason: error.message, actions: [] };
  return { status: "OK", actions: data || [] };
}
