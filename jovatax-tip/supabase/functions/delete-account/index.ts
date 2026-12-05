import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const BUCKET = "jovatax-files";

async function removeStoragePrefix(admin: ReturnType<typeof createClient>, prefix: string) {
  const walk = async (path: string) => {
    const { data, error } = await admin.storage.from(BUCKET).list(path, { limit: 200 });
    if (error || !data?.length) return;
    const files = data.filter((o) => o.id).map((o) => `${path}/${o.name}`);
    const folders = data.filter((o) => !o.id);
    if (files.length) await admin.storage.from(BUCKET).remove(files);
    for (const f of folders) await walk(`${path}/${f.name}`);
  };
  await walk(prefix);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response(JSON.stringify({ error: "Non authentifié" }), { status: 401 });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!service) {
    return new Response(JSON.stringify({ error: "BLOCKED", reason: "SUPABASE_SERVICE_ROLE_KEY manquant" }), { status: 503 });
  }

  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) {
    return new Response(JSON.stringify({ error: "Session invalide" }), { status: 401 });
  }
  const userId = userData.user.id;

  const admin = createClient(url, service);
  const tables = [
    "jovatax_delegation_actions",
    "jovatax_delegation_grants",
    "jovatax_ai_exchanges",
    "jovatax_payment_reminders",
    "jovatax_reports",
    "jovatax_assistant_messages",
    "jovatax_assistant_threads",
    "jovatax_assistant_memory",
    "jovatax_assistant_action_history",
    "jovatax_automation_runs",
    "jovatax_automation_prefs",
    "jovatax_mollie_payments",
    "jovatax_invoices",
    "jovatax_expenses",
    "jovatax_documents",
    "jovatax_subscriptions",
    "jovatax_privacy_requests",
    "jovatax_legal_consents",
    "jovatax_beta_consents",
    "jovatax_beta_members",
    "jovatax_profiles",
  ];
  for (const t of tables) {
    await admin.from(t).delete().eq("user_id", userId);
  }
  await admin.from("jovatax_accountant_comments").delete().eq("client_user_id", userId);
  await admin.from("jovatax_accountant_comments").delete().eq("author_user_id", userId);
  await admin.from("jovatax_accountant_access_log").delete().eq("client_user_id", userId);
  await admin.from("jovatax_accountant_access_log").delete().eq("actor_user_id", userId);
  await admin.from("jovatax_accountant_inbox").delete().eq("client_user_id", userId);
  await admin.from("jovatax_accountant_inbox").delete().eq("accountant_user_id", userId);
  await admin.from("jovatax_accountant_grants").delete().eq("client_user_id", userId);
  await admin.from("jovatax_accountant_grants").delete().eq("accountant_user_id", userId);

  await removeStoragePrefix(admin, userId);

  const { error: delAuth } = await admin.auth.admin.deleteUser(userId);
  if (delAuth) {
    return new Response(JSON.stringify({ error: delAuth.message }), { status: 500 });
  }

  return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
});
