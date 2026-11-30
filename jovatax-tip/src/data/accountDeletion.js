// @ts-check
import { getSupabase } from "../lib/supabase.js";
import { requestAccountDeletion as deleteClientData } from "./workspace.js";

/** Suppression complète via Edge Function (Auth + données). Fallback client si 503. */
export async function deleteAccountFully(userId) {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase non configuré");
  const { data, error } = await sb.functions.invoke("delete-account", { method: "POST" });
  if (!error && data?.ok) return { mode: "server" };
  if (error?.message?.includes("503") || data?.error === "BLOCKED") {
    await deleteClientData(userId);
    return { mode: "partial", reason: "Edge Function indisponible — données effacées, compte Auth à supprimer côté admin" };
  }
  if (error) throw error;
  return { mode: "server" };
}
