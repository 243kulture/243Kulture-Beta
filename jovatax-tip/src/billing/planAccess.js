// @ts-check
import {
  PAID_PLAN_SOURCES,
  normalizePlan,
  planAtLeast,
  resolveEffectivePlan,
  mollieCheckoutAmount,
  PLAN_CATALOG,
} from "./planCatalog.js";

export { normalizePlan, planAtLeast, resolveEffectivePlan, PLAN_CATALOG };

/** Paiement Mollie opérationnel (Edge Function + clés côté serveur requis). */
export function isMollieConfigured() {
  return import.meta.env.VITE_MOLLIE_READY === "true";
}

/**
 * Plan effectivement débloqué — jamais payant via toggle local.
 * Aligné sur RPC jovatax_effective_plan (sources mollie|admin uniquement).
 * @param {{ plan?: string, plan_source?: string, subscription_status?: string } | null | undefined} profileRow
 * @returns {import("./planCatalog.js").PlanId}
 */
export function effectivePlan(profileRow) {
  return resolveEffectivePlan({
    plan: profileRow?.plan,
    plan_source: profileRow?.plan_source,
    subscription_status: profileRow?.subscription_status,
  });
}

/**
 * Fusionne un résultat RPC serveur avec le profil local.
 * Le serveur gagne toujours s'il répond (anti-toggle client).
 * @param {{ plan?: string, plan_source?: string } | null | undefined} profileRow
 * @param {{ plan?: string, premium?: boolean, server?: boolean, paid?: boolean } | null | undefined} serverPlan
 * @returns {import("./planCatalog.js").PlanId}
 */
export function effectivePlanWithServer(profileRow, serverPlan) {
  if (serverPlan?.server) {
    return normalizePlan(serverPlan.plan);
  }
  return effectivePlan(profileRow);
}

/**
 * Peut-on *activer* / lancer un checkout pour ce plan ?
 * Le *choix* (intention) peut toujours être enregistré — voir planChoice.canPersistPlanChoice.
 * @param {string} requested
 * @param {boolean} persistence
 */
export function canSelectPlan(requested, persistence) {
  const plan = normalizePlan(requested);
  if (plan === "essentiel") return true;
  if (!persistence) return true; // aperçu local — pas un paiement serveur
  return isMollieConfigured();
}

/** Alias explicite : activation payante (Mollie), pas simple sélection UI. */
export function canActivatePaidPlan(requested, persistence) {
  return canSelectPlan(requested, persistence);
}

/** Capacités IA absentes (pas de LLM cloud) — ne jamais les présenter comme actives. */
export function assistantAiProviderStatus() {
  return {
    llmProvider: false,
    deterministicEngines: true,
    reason: "Assistant à intentions + moteurs Jovatax uniquement — pas de clé LLM cloud en bêta.",
  };
}

/** @param {string | null | undefined} plan */
export function isPremiumLike(plan) {
  return planAtLeast(plan, "standard_plus");
}

/** Compat : ancien booléen premium. */
export function isPremiumFlag(plan) {
  return isPremiumLike(plan);
}

/**
 * @param {string} planId
 * @returns {{ amount: string, currency: string, description: string, productId: string, priceId: string } | null}
 */
export function checkoutSpecForPlan(planId) {
  return mollieCheckoutAmount(/** @type {any} */ (normalizePlan(planId)));
}

export { PAID_PLAN_SOURCES };
