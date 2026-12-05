import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { apLookupParticipant, apSendDocument } from "../_shared/peppol/adapter.ts";
import { buildUblInvoiceXml, validatePeppolSeller, validateUblStructure } from "../_shared/peppol/ubl.ts";
import { loadPeppolEnv } from "../_shared/peppol/types.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type" };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const env = loadPeppolEnv();
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!service || !supabaseUrl) {
    return json(503, { error: "Supabase service missing", actionRequired: "BLOCKED — ACTION REQUIRED: SUPABASE_SERVICE_ROLE_KEY" });
  }

  const auth = req.headers.get("Authorization");
  if (!auth) return json(401, { error: "Unauthorized" });

  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return json(401, { error: "Invalid session" });
  const userId = userData.user.id;

  const body = await req.json().catch(() => null);
  if (!body?.invoice?.id) return json(400, { error: "invoice.id required" });

  if (!env.configured) {
    return json(503, {
      error: "Access Point not configured",
      actionRequired: `BLOCKED — ACTION REQUIRED: set ${env.missing.join(", ")} on Supabase secrets`,
      missing: env.missing,
    });
  }

  const admin = createClient(supabaseUrl, service);
  const { data: invRow } = await admin.from("jovatax_invoices").select("payload").eq("user_id", userId).eq("id", body.invoice.id).maybeSingle();

  const invoice = { ...(invRow?.payload || {}), ...body.invoice };
  const seller = body.seller || {};
  const sellerVal = validatePeppolSeller(seller);
  if (!sellerVal.ok) return json(422, { error: "Identité vendeur incomplète pour Peppol", details: sellerVal.errors });

  const buyerId = invoice.numeroEntreprise || "";
  const lookup = await apLookupParticipant(env, buyerId);
  if (!lookup.registered) {
    return json(422, { error: "Destinataire non enregistré Peppol ou lookup échoué", lookup });
  }

  const ubl = buildUblInvoiceXml(invoice, seller);
  const val = validateUblStructure(ubl);
  if (!val.ok) return json(422, { error: "UBL validation failed", details: val.errors });

  const { data: tx, error: txErr } = await admin
    .from("jovatax_peppol_transmissions")
    .insert({
      user_id: userId,
      invoice_id: invoice.id,
      direction: "outbound",
      status: "submitting",
      ap_provider: env.provider,
      metadata: { buyerId },
    })
    .select("id")
    .single();
  if (txErr) return json(500, { error: txErr.message });

  const send = await apSendDocument(env, ubl);
  await admin.from("jovatax_peppol_events").insert({ transmission_id: tx.id, kind: send.ok ? "ap_accept" : "ap_reject", payload: send });

  if (!send.ok) {
    await admin
      .from("jovatax_peppol_transmissions")
      .update({ status: send.retryable ? "failed_retryable" : "rejected", last_error: send.error, updated_at: new Date().toISOString() })
      .eq("id", tx.id);
    return json(502, { error: send.error, peppolStatus: send.retryable ? "failed_retryable" : "rejected", transmissionId: tx.id });
  }

  await admin
    .from("jovatax_peppol_transmissions")
    .update({
      status: "submitted",
      ap_message_id: send.apMessageId,
      updated_at: new Date().toISOString(),
      metadata: { buyerId, apMessageId: send.apMessageId },
    })
    .eq("id", tx.id);

  const payload = { ...(invRow?.payload || invoice), peppolStatus: "submitted", peppolApMessageId: send.apMessageId, peppolTransmissionId: tx.id };
  await admin.from("jovatax_invoices").upsert({ user_id: userId, id: invoice.id, payload, updated_at: new Date().toISOString() });

  return json(200, {
    peppolStatus: "submitted",
    apMessageId: send.apMessageId,
    transmissionId: tx.id,
  });
});

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
