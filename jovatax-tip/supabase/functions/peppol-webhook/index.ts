import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  mapBillitFlowStateToStatus,
  parseBillitWebhookPayload,
  verifyBillitWebhookSignature,
} from "../_shared/peppol/webhook.ts";

/**
 * Webhook Billit (Message/Order) — vérifie Billit-Signature (HMAC).
 * Ne marque delivered que sur EInvoiceFlowState explicite + identifiant connu.
 * Doc : https://docs.billit.be/docs/verify-signature
 *       https://docs.billit.be/docs/use-webhooks-to-catch-e-invoice-statuses
 */
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const secret = Deno.env.get("PEPPOL_WEBHOOK_SECRET");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!secret || !service || !supabaseUrl) {
    return new Response(JSON.stringify({ error: "BLOCKED — ACTION REQUIRED: PEPPOL_WEBHOOK_SECRET + service role" }), { status: 503 });
  }

  const rawBody = await req.text();
  const billitSig = req.headers.get("Billit-Signature") || req.headers.get("billit-signature");
  const legacySig = req.headers.get("x-peppol-signature") || req.headers.get("x-webhook-signature");

  let authorized = false;
  if (billitSig) {
    const v = await verifyBillitWebhookSignature(secret, billitSig, rawBody);
    authorized = v.ok;
  } else if (legacySig && legacySig === secret) {
    // Compat tests locaux uniquement — Billit envoie Billit-Signature
    authorized = true;
  }
  if (!authorized) return new Response("Unauthorized", { status: 401 });

  const payload = (() => {
    try {
      return JSON.parse(rawBody || "{}");
    } catch {
      return {};
    }
  })();

  const parsed = parseBillitWebhookPayload(payload);
  const apMessageId = parsed.orderId;
  if (!apMessageId) return new Response(JSON.stringify({ ok: false, error: "missing OrderID/apMessageId" }), { status: 400 });

  const safeId = apMessageId.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safeId) return new Response(JSON.stringify({ ok: false, error: "invalid id" }), { status: 400 });

  const admin = createClient(supabaseUrl, service);
  const { data: tx } = await admin
    .from("jovatax_peppol_transmissions")
    .select("*")
    .or(`ap_message_id.eq.${safeId},metadata->>orderId.eq.${safeId},metadata->>apMessageId.eq.${safeId}`)
    .maybeSingle();

  const mapped = mapBillitFlowStateToStatus(parsed.flowState, parsed.success);
  const event = parsed.flowState || payload.event || payload.type || "unknown";

  if (event === "inbound_invoice" && payload.userId) {
    await admin.from("jovatax_peppol_transmissions").insert({
      user_id: payload.userId,
      invoice_id: payload.invoiceId || `IN-${safeId}`,
      direction: "inbound",
      status: "received",
      ap_message_id: safeId,
      metadata: payload,
    });
    return new Response(JSON.stringify({ ok: true }));
  }

  if (tx && mapped === "delivered") {
    await admin.from("jovatax_peppol_transmissions").update({ status: "delivered", updated_at: new Date().toISOString() }).eq("id", tx.id);
    await admin.from("jovatax_peppol_events").insert({ transmission_id: tx.id, kind: "delivered", payload });
  } else if (tx && mapped === "rejected") {
    await admin.from("jovatax_peppol_transmissions").update({ status: "rejected", updated_at: new Date().toISOString() }).eq("id", tx.id);
    await admin.from("jovatax_peppol_events").insert({ transmission_id: tx.id, kind: "rejected", payload });
  } else if (tx) {
    await admin.from("jovatax_peppol_events").insert({ transmission_id: tx.id, kind: event, payload });
  }

  return new Response(JSON.stringify({ ok: true, matched: Boolean(tx), mappedStatus: mapped }), {
    headers: { "Content-Type": "application/json" },
  });
});
