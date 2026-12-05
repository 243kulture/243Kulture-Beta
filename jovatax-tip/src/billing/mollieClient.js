// @ts-check
import { getSupabase } from "../lib/supabase.js";
import { isMollieConfigured, checkoutSpecForPlan, normalizePlan } from "./planAccess.js";

/**
 * Démarre un checkout Mollie via Edge Function (jamais d'activation simulée).
 * @param {string} redirectUrl
 * @param {string} [planId] standard | standard_plus | pro_plus (legacy: premium)
 * @returns {Promise<{ checkoutUrl?: string, blocked?: boolean, reason?: string, plan?: string, amount?: string, humanNote?: string }>}
 */
export async function startPremiumCheckout(redirectUrl, planId = "standard_plus") {
  if (!isMollieConfigured()) {
    return { blocked: true, reason: "Mollie non configuré (VITE_MOLLIE_READY)" };
  }
  const plan = normalizePlan(planId === "premium" ? "standard_plus" : planId);
  if (plan === "essentiel") {
    return { blocked: true, reason: "Plan gratuit — pas de checkout" };
  }
  const spec = checkoutSpecForPlan(plan);
  if (!spec) return { blocked: true, reason: "Plan checkout inconnu" };

  const sb = getSupabase();
  if (!sb) return { blocked: true, reason: "Supabase non configuré" };
  const { data, error } = await sb.functions.invoke("mollie-create-checkout", {
    body: { redirectUrl, planId: plan },
  });
  if (error) {
    const blocked = error.message?.includes("503") || data?.status === "BLOCKED";
    return { blocked, reason: data?.reason || error.message, plan };
  }
  if (data?.status === "BLOCKED") return { blocked: true, reason: data.reason, plan };
  return {
    checkoutUrl: data?.checkoutUrl,
    paymentId: data?.paymentId || null,
    plan: data?.plan || plan,
    amount: data?.amount || spec.amount,
    humanNote: data?.humanNote,
  };
}

/** @deprecated use startPremiumCheckout(url, planId) */
export async function startPlanCheckout(redirectUrl, planId) {
  return startPremiumCheckout(redirectUrl, planId);
}

/**
 * Lit le dernier paiement Mollie + abonnement (SELECT RLS owner).
 * Ne fabrique jamais un statut « paid » : renvoie ce que la DB contient.
 * @param {string} userId
 * @returns {Promise<{
 *   subscriptionStatus: string | null,
 *   subscriptionPlan: string | null,
 *   lastPaymentStatus: string | null,
 *   lastPaymentId: string | null,
 *   lastPaymentPlan: string | null,
 *   error?: string,
 * }>}
 */
export async function fetchLatestBillingState(userId) {
  const empty = {
    subscriptionStatus: null,
    subscriptionPlan: null,
    lastPaymentStatus: null,
    lastPaymentId: null,
    lastPaymentPlan: null,
  };
  if (!userId) return empty;
  const sb = getSupabase();
  if (!sb) return { ...empty, error: "Supabase non configuré" };

  const [subRes, payRes] = await Promise.all([
    sb
      .from("jovatax_subscriptions")
      .select("status, plan, updated_at")
      .eq("user_id", userId)
      .maybeSingle(),
    sb
      .from("jovatax_mollie_payments")
      .select("payment_id, status, target_plan, processed_at")
      .eq("user_id", userId)
      .order("processed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (subRes.error && payRes.error) {
    return { ...empty, error: subRes.error.message || payRes.error.message };
  }

  const pay = payRes.data;
  const sub = subRes.data;
  return {
    subscriptionStatus: sub?.status ?? null,
    subscriptionPlan: sub?.plan ? normalizePlan(sub.plan) : null,
    lastPaymentStatus: pay?.status ?? null,
    lastPaymentId: pay?.payment_id ?? null,
    lastPaymentPlan: pay?.target_plan ? normalizePlan(pay.target_plan) : null,
    error: subRes.error?.message || payRes.error?.message,
  };
}
