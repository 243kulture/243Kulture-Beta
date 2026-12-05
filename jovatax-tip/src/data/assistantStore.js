// @ts-check
import { getSupabase } from "../lib/supabase.js";
import {
  emptyMemory,
  memoryFromRow,
  memoryToRow,
  assertMemoryOwner,
} from "../engine/chat/assistantMemory.js";

/**
 * Charge la mémoire assistant d'un user (RLS). Jamais cross-user.
 * @param {string} userId
 */
export async function loadAssistantMemory(userId) {
  if (!userId) throw new Error("userId requis");
  const sb = getSupabase();
  if (!sb) return emptyMemory(userId);
  const { data, error } = await sb
    .from("jovatax_assistant_memory")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return memoryFromRow(data, userId);
}

/**
 * @param {import("../engine/chat/assistantMemory.js").AssistantMemory} memory
 */
export async function saveAssistantMemory(memory) {
  assertMemoryOwner(memory, memory.userId);
  const sb = getSupabase();
  if (!sb) return { persisted: false, reason: "Supabase non configuré" };
  const row = memoryToRow(memory);
  const { error } = await sb.from("jovatax_assistant_memory").upsert(row, { onConflict: "user_id" });
  if (error) throw error;
  return { persisted: true };
}

/** @param {string} userId */
export async function deleteAssistantMemory(userId) {
  const sb = getSupabase();
  if (!sb) return;
  await sb.from("jovatax_assistant_messages").delete().eq("user_id", userId);
  await sb.from("jovatax_assistant_threads").delete().eq("user_id", userId);
  await sb.from("jovatax_assistant_memory").delete().eq("user_id", userId);
}

/**
 * Thread + messages pour reconnect. Crée un thread si absent.
 * @param {string} userId
 */
export async function loadOrCreateThread(userId) {
  const sb = getSupabase();
  if (!sb) return { threadId: null, messages: [], persisted: false };
  const { data: existing, error } = await sb
    .from("jovatax_assistant_threads")
    .select("id")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  let threadId = existing?.id;
  if (!threadId) {
    const { data: created, error: cErr } = await sb
      .from("jovatax_assistant_threads")
      .insert({ user_id: userId, title: "Bêta assistant" })
      .select("id")
      .single();
    if (cErr) throw cErr;
    threadId = created.id;
  }
  const { data: msgs, error: mErr } = await sb
    .from("jovatax_assistant_messages")
    .select("id,role,content,meta,created_at")
    .eq("user_id", userId)
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true })
    .limit(100);
  if (mErr) throw mErr;
  return { threadId, messages: msgs || [], persisted: true };
}

/**
 * @param {string} userId
 * @param {string} threadId
 * @param {"user"|"assistant"|"system"} role
 * @param {string} content
 * @param {Record<string, any>} [meta]
 */
export async function appendAssistantMessage(userId, threadId, role, content, meta = {}) {
  const sb = getSupabase();
  if (!sb || !threadId) return { persisted: false };
  const { error } = await sb.from("jovatax_assistant_messages").insert({
    user_id: userId,
    thread_id: threadId,
    role,
    content,
    meta: meta && typeof meta === "object" ? meta : {},
  });
  if (error) throw error;
  await sb
    .from("jovatax_assistant_threads")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", threadId)
    .eq("user_id", userId);
  return { persisted: true };
}

/**
 * Plan effectif côté serveur (RPC). Fallback client si RPC indisponible.
 * paid = Mollie commercial only ; testAccess = grant admin (≠ paid).
 * @param {string} [userId]
 * @returns {Promise<{ plan: string, source: string, premium: boolean, paid: boolean, testAccess: boolean, server: boolean, subscription_status?: string }>}
 */
export async function fetchEffectivePlanServer(userId) {
  const sb = getSupabase();
  if (!sb) {
    return { plan: "essentiel", source: "offline", premium: false, paid: false, testAccess: false, server: false };
  }
  const { data, error } = await sb.rpc("jovatax_effective_plan", userId ? { p_uid: userId } : {});
  if (error || !data) {
    return { plan: "essentiel", source: "rpc_unavailable", premium: false, paid: false, testAccess: false, server: false };
  }
  const raw = data.plan || "essentiel";
  const plan =
    raw === "premium" ? "standard_plus" : ["essentiel", "standard", "standard_plus", "pro_plus"].includes(raw) ? raw : "essentiel";
  const source = data.source || "default";
  const testAccess =
    data.testAccess === true || data.test_access === true || (source === "admin" && plan !== "essentiel");
  // Ne jamais dériver paid depuis le seul plan (admin ≠ commercial Mollie).
  const paid = data.paid === true || (source === "mollie" && plan !== "essentiel" && data.paid !== false);
  return {
    plan,
    source,
    premium: !!data.premium || plan === "standard_plus" || plan === "pro_plus",
    paid: !!paid && !testAccess,
    testAccess,
    subscription_status: data.subscription_status,
    server: true,
  };
}
