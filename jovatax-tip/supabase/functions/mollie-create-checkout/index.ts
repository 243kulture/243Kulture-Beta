import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const MOLLIE_API = "https://api.mollie.com/v2";

/** HUMAN must create Mollie products/prices — placeholders documented in planCatalog. */
const PLAN_CHECKOUT: Record<
  string,
  { amount: string; description: string; plan: string; pricePlaceholder: string }
> = {
  standard: {
    amount: "8.99",
    description: "Jovatax Standard — mensuel",
    plan: "standard",
    pricePlaceholder: "HUMAN_CREATE_MOLLIE_PRICE_STANDARD_899",
  },
  standard_plus: {
    amount: "29.00",
    description: "Jovatax Standard Plus — mensuel",
    plan: "standard_plus",
    pricePlaceholder: "HUMAN_CREATE_MOLLIE_PRICE_STANDARD_PLUS_2900",
  },
  // legacy alias
  premium: {
    amount: "29.00",
    description: "Jovatax Standard Plus — mensuel",
    plan: "standard_plus",
    pricePlaceholder: "HUMAN_CREATE_MOLLIE_PRICE_STANDARD_PLUS_2900",
  },
  pro_plus: {
    amount: "119.00",
    description: "Jovatax Pro+ — mensuel",
    plan: "pro_plus",
    pricePlaceholder: "HUMAN_CREATE_MOLLIE_PRICE_PRO_PLUS_11900",
  },
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const apiKey = Deno.env.get("MOLLIE_API_KEY");
  if (!apiKey) {
    return new Response(JSON.stringify({ status: "BLOCKED", reason: "MOLLIE_API_KEY non configurée" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response(JSON.stringify({ error: "Non authentifié" }), { status: 401 });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) return new Response(JSON.stringify({ error: "Session invalide" }), { status: 401 });

  const { data: compliance, error: complianceErr } = await userClient.rpc("jovatax_compliance_status");
  if (complianceErr || !compliance?.dataWriteAllowed) {
    return new Response(
      JSON.stringify({ error: "BETA_GATE", reason: "Accès bêta et consentements requis avant paiement" }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    );
  }

  const body = await req.json().catch(() => ({}));
  const redirectUrl = body.redirectUrl || Deno.env.get("MOLLIE_REDIRECT_URL") || "https://jovatax.app/billing/return";
  const requested = String(body.planId || body.plan || "standard_plus").toLowerCase();
  const spec = PLAN_CHECKOUT[requested];
  if (!spec) {
    return new Response(
      JSON.stringify({ status: "BLOCKED", reason: `Plan inconnu ou non payant: ${requested}` }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  // Optional: real Mollie price id if HUMAN created it (env override)
  const envPrice =
    Deno.env.get(`MOLLIE_PRICE_${spec.plan.toUpperCase()}`) ||
    Deno.env.get("MOLLIE_PRICE_ID");

  const paymentRes = await fetch(`${MOLLIE_API}/payments`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: { currency: "EUR", value: spec.amount },
      description: spec.description,
      redirectUrl,
      webhookUrl: Deno.env.get("MOLLIE_WEBHOOK_URL"),
      metadata: {
        user_id: userData.user.id,
        plan: spec.plan,
        mollie_price_placeholder: spec.pricePlaceholder,
        mollie_price_id: envPrice || null,
      },
    }),
  });
  const payment = await paymentRes.json();
  if (!paymentRes.ok) {
    return new Response(JSON.stringify({ error: payment.detail || payment.title || "Mollie error" }), { status: 502 });
  }

  return new Response(
    JSON.stringify({
      checkoutUrl: payment._links?.checkout?.href,
      paymentId: payment.id,
      plan: spec.plan,
      amount: spec.amount,
      humanNote: envPrice
        ? null
        : `Créer le prix Mollie ${spec.pricePlaceholder} puis définir MOLLIE_PRICE_${spec.plan.toUpperCase()}`,
    }),
    { headers: { "Content-Type": "application/json" } },
  );
});
