import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const MOLLIE_API = "https://api.mollie.com/v2";

function planFromPayment(payment: {
  amount?: { value?: string };
  metadata?: { plan?: string };
}): string {
  const meta = payment.metadata?.plan;
  if (meta === "standard" || meta === "standard_plus" || meta === "pro_plus") return meta;
  if (meta === "premium") return "standard_plus";
  const v = payment.amount?.value;
  if (v === "8.99") return "standard";
  if (v === "29.00") return "standard_plus";
  if (v === "119.00") return "pro_plus";
  // Unknown amount — never invent Premium
  return "";
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const apiKey = Deno.env.get("MOLLIE_API_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!apiKey || !service) return new Response("BLOCKED", { status: 503 });

  const form = await req.formData().catch(() => null);
  const id = form?.get("id")?.toString();
  if (!id) return new Response("missing id", { status: 400 });

  const payRes = await fetch(`${MOLLIE_API}/payments/${id}`, { headers: { Authorization: `Bearer ${apiKey}` } });
  const payment = await payRes.json();
  if (!payRes.ok) return new Response("payment fetch failed", { status: 502 });

  const userId = payment.metadata?.user_id;
  if (!userId) return new Response("ok", { status: 200 });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, service);
  const targetPlan = planFromPayment(payment);

  // Idempotency: skip if this payment_id already processed with same status
  const { data: prior } = await admin
    .from("jovatax_mollie_payments")
    .select("payment_id, status")
    .eq("payment_id", id)
    .maybeSingle();

  if (prior && prior.status === payment.status) {
    return new Response("ok", { status: 200, headers: { "X-Idempotent-Replay": "1" } });
  }

  await admin.from("jovatax_mollie_payments").upsert({
    payment_id: id,
    user_id: userId,
    status: payment.status,
    amount_value: payment.amount?.value || null,
    currency: payment.amount?.currency || "EUR",
    raw_status: payment.status,
    target_plan: targetPlan || null,
    metadata: payment.metadata || {},
    processed_at: new Date().toISOString(),
  });

  if (payment.status === "paid") {
    if (!targetPlan) {
      // Paid but unknown product — do NOT activate a plan
      return new Response("ok_unknown_plan", { status: 200 });
    }
    await admin.from("jovatax_profiles").upsert({
      user_id: userId,
      plan: targetPlan,
      plan_source: "mollie",
      updated_at: new Date().toISOString(),
    });
    await admin.from("jovatax_subscriptions").upsert({
      user_id: userId,
      status: "active",
      plan: targetPlan,
      amount_value: payment.amount?.value || null,
      mollie_customer_id: payment.customerId || null,
      mollie_price_id: payment.metadata?.mollie_price_id || null,
      updated_at: new Date().toISOString(),
    });
  } else if (["failed", "canceled", "expired"].includes(payment.status)) {
    await admin.from("jovatax_subscriptions").upsert({
      user_id: userId,
      status: payment.status === "canceled" ? "cancelled" : "inactive",
      updated_at: new Date().toISOString(),
    });
    // Downgrade rights when payment failed/cancelled/expired (unless another active sub)
    if (["failed", "canceled", "expired"].includes(payment.status)) {
      const { data: prof } = await admin
        .from("jovatax_profiles")
        .select("plan, plan_source")
        .eq("user_id", userId)
        .maybeSingle();
      if (prof?.plan_source === "mollie") {
        await admin.from("jovatax_profiles").upsert({
          user_id: userId,
          plan: "essentiel",
          plan_source: "default",
          updated_at: new Date().toISOString(),
        });
      }
    }
  }

  return new Response("ok", { status: 200 });
});
