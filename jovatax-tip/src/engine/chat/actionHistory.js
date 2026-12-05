// @ts-check
/**
 * Historique d'actions assistant — pure / locale (pas d'import supabase).
 * Persistance cloud : src/data/assistantActionHistory.js
 */
import { deriveActionPhase } from "./actionPhases.js";

/**
 * @param {{ userId?: string | null, kind: string, phase?: string, payload?: object, result?: object, confidence?: string, reply?: any }} entry
 */
export function recordAssistantActionLocal(entry) {
  const phase = entry.phase || (entry.reply ? deriveActionPhase(entry.reply) : "explanation");
  return {
    status: "LOCAL",
    entry: {
      kind: entry.kind,
      phase,
      payload: entry.payload || {},
      result: entry.result || {},
      confidence: entry.confidence || entry.reply?.confidence?.status || null,
      userId: entry.userId || null,
      id: `local_${Date.now()}`,
      created_at: new Date().toISOString(),
    },
  };
}

/** Alias stable pour callers qui n'ont pas encore branché la persistance. */
export async function recordAssistantAction(entry) {
  return recordAssistantActionLocal(entry);
}

export async function listAssistantActions(_userId, _limit = 40) {
  return { status: "LOCAL", actions: [] };
}

/**
 * Mémoire locale (session) pour historique même sans Supabase.
 */
export function createLocalActionHistory(max = 50) {
  /** @type {any[]} */
  const items = [];
  return {
    /**
     * @param {any} entry
     */
    push(entry) {
      items.unshift({
        ...entry,
        id: entry.id || `local_${Date.now()}`,
        created_at: entry.created_at || new Date().toISOString(),
      });
      if (items.length > max) items.length = max;
      return items[0];
    },
    list() {
      return [...items];
    },
    clear() {
      items.length = 0;
    },
  };
}
