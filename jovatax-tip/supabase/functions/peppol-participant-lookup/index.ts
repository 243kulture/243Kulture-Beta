import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { apLookupParticipant } from "../_shared/peppol/adapter.ts";
import { loadPeppolEnv } from "../_shared/peppol/types.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const env = loadPeppolEnv();
  const auth = req.headers.get("Authorization");
  if (!auth) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { error } = await userClient.auth.getUser();
  if (error) return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401 });

  const body = await req.json().catch(() => ({}));
  const participantId = body.participantId;
  if (!participantId) return new Response(JSON.stringify({ error: "participantId required" }), { status: 400 });

  if (!env.configured) {
    return new Response(
      JSON.stringify({
        blocked: true,
        actionRequired: `BLOCKED — ACTION REQUIRED: ${env.missing.join(", ")}`,
      }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  }

  const lookup = await apLookupParticipant(env, participantId);
  return new Response(JSON.stringify(lookup), { headers: { "Content-Type": "application/json", ...cors } });
});
