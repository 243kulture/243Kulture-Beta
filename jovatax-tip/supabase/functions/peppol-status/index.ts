import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const auth = req.headers.get("Authorization");
  if (!auth) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: userData, error } = await userClient.auth.getUser();
  if (error || !userData.user) return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401 });

  const body = await req.json().catch(() => ({}));
  const { data: tx } = await userClient
    .from("jovatax_peppol_transmissions")
    .select("id,status,ap_message_id,last_error,updated_at")
    .eq("id", body.transmissionId)
    .maybeSingle();

  return new Response(JSON.stringify({ transmission: tx }), { headers: { "Content-Type": "application/json", ...cors } });
});
