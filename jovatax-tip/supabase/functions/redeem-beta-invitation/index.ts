import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

async function hashToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token.trim());
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

type InviteRow = {
  id: string;
  email: string;
  expires_at: string;
  revoked_at: string | null;
  redeemed_by: string | null;
  status?: string | null;
  role?: string | null;
};

function validateInvite(invite: InviteRow | null, email: string, now: Date) {
  if (!invite) return "NOT_FOUND";
  const status = invite.status || (invite.revoked_at ? "DISABLED" : invite.redeemed_by ? "ACTIVE" : "INVITED");
  if (status === "DISABLED" || invite.revoked_at) return "DISABLED";
  if (status === "ACTIVE" || invite.redeemed_by) return "ALREADY_USED";
  if (status !== "INVITED") return "NOT_FOUND";
  if (new Date(invite.expires_at) < now) return "EXPIRED";
  if (invite.email.trim().toLowerCase() !== email.trim().toLowerCase()) return "EMAIL_MISMATCH";
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "NOT_FOUND", message: "Non authentifié" }), { status: 401 });
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!service) {
    return new Response(JSON.stringify({ error: "BLOCKED", reason: "SUPABASE_SERVICE_ROLE_KEY manquant" }), {
      status: 503,
    });
  }

  let body: { token?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "NOT_FOUND", message: "Corps invalide" }), { status: 400 });
  }
  const token = (body.token || "").trim();
  if (!token) {
    return new Response(JSON.stringify({ error: "NOT_FOUND", message: "Token manquant" }), { status: 400 });
  }

  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user?.email) {
    return new Response(JSON.stringify({ error: "NOT_FOUND", message: "Session invalide" }), { status: 401 });
  }
  const userId = userData.user.id;
  const email = userData.user.email;

  const admin = createClient(url, service);

  const { data: existingMember } = await admin
    .from("jovatax_beta_members")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (existingMember) {
    return new Response(JSON.stringify({ error: "ALREADY_MEMBER" }), {
      status: 409,
      headers: { "Content-Type": "application/json" },
    });
  }

  const tokenHash = await hashToken(token);
  const { data: invite, error: invErr } = await admin
    .from("jovatax_beta_invitations")
    .select("id,email,expires_at,revoked_at,redeemed_by,status,role")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (invErr) {
    return new Response(JSON.stringify({ error: invErr.message }), { status: 500 });
  }

  const fail = validateInvite(invite as InviteRow | null, email, new Date());
  if (fail) {
    return new Response(JSON.stringify({ error: fail }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const inv = invite as InviteRow;
  const role = inv.role === "admin" ? "admin" : "tester";

  // Double-check capacity (trigger SQL aussi) — refuse si slots saturés pour ce rôle
  const { data: slotCounts } = await admin.rpc("jovatax_beta_slot_counts");
  if (slotCounts) {
    const remaining =
      role === "admin" ? Number(slotCounts.adminsRemaining ?? 0) : Number(slotCounts.testersRemaining ?? 0);
    // L'invitation INVITED consomme déjà un slot — OK si remaining >= 0 et invitation présente
    if (remaining < 0) {
      return new Response(JSON.stringify({ error: "SLOTS_FULL" }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  const { error: memberErr } = await admin.from("jovatax_beta_members").insert({
    user_id: userId,
    invitation_id: inv.id,
    role,
  });
  if (memberErr) {
    return new Response(JSON.stringify({ error: memberErr.message }), { status: 500 });
  }

  // Garde-fou : jamais ACTIVE sans membre (bug historique non-transactionnel).
  const { data: memberCheck } = await admin
    .from("jovatax_beta_members")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!memberCheck) {
    return new Response(JSON.stringify({ error: "MEMBER_INSERT_FAILED" }), { status: 500 });
  }

  const { data: updated, error: updErr } = await admin
    .from("jovatax_beta_invitations")
    .update({
      redeemed_by: userId,
      redeemed_at: new Date().toISOString(),
      status: "ACTIVE",
    })
    .eq("id", inv.id)
    .eq("status", "INVITED")
    .is("redeemed_by", null)
    .select("id");
  if (updErr) {
    return new Response(JSON.stringify({ error: updErr.message }), { status: 500 });
  }
  if (!updated?.length) {
    return new Response(JSON.stringify({ error: "ALREADY_USED" }), { status: 400 });
  }

  return new Response(JSON.stringify({ ok: true, invitationId: inv.id, role }), {
    headers: { "Content-Type": "application/json" },
  });
});
