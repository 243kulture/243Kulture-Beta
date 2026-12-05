// @ts-check
/**
 * Choix d'abonnement (intention) ≠ plan actif (droits payés).
 * Persistance via preferences.billing — pas de colonne SQL / migration.
 * Les droits restent gouvernés par resolveEffectivePlan / RPC (mollie|admin).
 * Admin-test (`plan_source: admin`) ≠ paid Mollie — copy « Pro test bêta ».
 */
import { normalizePlan, PLAN_ORDER, getPlanDef } from "./planCatalog.js";

/** @typedef {"none"|"selected"|"checkout_pending"|"awaiting_webhook"|"active"|"failed"|"canceled"|"expired"} ChoiceStatus */

/**
 * @typedef {Object} BillingChoice
 * @property {import("./planCatalog.js").PlanId} chosenPlan
 * @property {ChoiceStatus} choiceStatus
 * @property {string | null} chosenAt
 * @property {string | null} lastPaymentId
 * @property {string | null} lastPaymentStatus
 * @property {boolean} [testAccess]
 */

/**
 * @param {unknown} raw
 * @returns {BillingChoice}
 */
export function normalizeBillingChoice(raw) {
  const o = raw && typeof raw === "object" ? /** @type {Record<string, unknown>} */ (raw) : {};
  const status = String(o.choiceStatus || "none");
  const allowed = new Set([
    "none",
    "selected",
    "checkout_pending",
    "awaiting_webhook",
    "active",
    "failed",
    "canceled",
    "expired",
  ]);
  return {
    chosenPlan: normalizePlan(/** @type {string} */ (o.chosenPlan || o.plan || "essentiel")),
    choiceStatus: /** @type {ChoiceStatus} */ (allowed.has(status) ? status : "none"),
    chosenAt: typeof o.chosenAt === "string" ? o.chosenAt : null,
    lastPaymentId: typeof o.lastPaymentId === "string" ? o.lastPaymentId : null,
    lastPaymentStatus: typeof o.lastPaymentStatus === "string" ? o.lastPaymentStatus : null,
    testAccess: o.testAccess === true,
  };
}

/**
 * @param {Record<string, unknown> | null | undefined} preferences
 * @returns {BillingChoice}
 */
export function readBillingChoice(preferences) {
  const prefs = preferences && typeof preferences === "object" ? preferences : {};
  return normalizeBillingChoice(prefs.billing);
}

/**
 * @param {Partial<BillingChoice> & { chosenPlan?: string }} patch
 * @returns {BillingChoice}
 */
export function buildBillingChoice(patch) {
  const base = normalizeBillingChoice(patch);
  return {
    ...base,
    chosenPlan: normalizePlan(patch.chosenPlan ?? base.chosenPlan),
    chosenAt: patch.chosenAt ?? base.chosenAt ?? new Date().toISOString(),
    testAccess: patch.testAccess === true || base.testAccess === true,
  };
}

/**
 * Après sync serveur : si le plan actif couvre le choix, marquer actif.
 * Ne jamais écrire `lastPaymentStatus: paid` pour un grant admin (≠ Mollie).
 * Ne jamais écraser un choix payant par Essentiel sans statut d'échec explicite.
 * @param {BillingChoice} choice
 * @param {string} activePlan
 * @param {string | null | undefined} subscriptionStatus
 * @param {{ planSource?: string | null }} [opts]
 * @returns {BillingChoice}
 */
export function reconcileChoiceWithActive(choice, activePlan, subscriptionStatus, opts = {}) {
  const active = normalizePlan(activePlan);
  const chosen = normalizePlan(choice.chosenPlan);
  const sub = subscriptionStatus ? String(subscriptionStatus) : null;
  const planSource = opts.planSource ? String(opts.planSource) : null;
  const isAdminTest = planSource === "admin";

  if (!isAdminTest && sub && ["failed", "canceled", "cancelled", "expired"].includes(sub)) {
    const mapped = sub === "cancelled" ? "canceled" : /** @type {ChoiceStatus} */ (sub);
    return {
      ...choice,
      choiceStatus: mapped,
      lastPaymentStatus: sub,
      testAccess: false,
    };
  }

  if (active !== "essentiel" && PLAN_ORDER.indexOf(active) >= PLAN_ORDER.indexOf(chosen)) {
    return {
      ...choice,
      chosenPlan: active,
      choiceStatus: "active",
      testAccess: isAdminTest,
      lastPaymentStatus: isAdminTest
        ? null
        : sub || (choice.lastPaymentStatus === "paid" ? "paid" : choice.lastPaymentStatus) || "paid",
    };
  }

  if (active !== "essentiel" && choice.choiceStatus === "none") {
    return {
      ...choice,
      chosenPlan: active,
      choiceStatus: "active",
      testAccess: isAdminTest,
      lastPaymentStatus: isAdminTest ? null : choice.lastPaymentStatus,
    };
  }

  if (isAdminTest && active !== "essentiel") {
    return { ...choice, choiceStatus: "active", testAccess: true, lastPaymentStatus: null };
  }

  return { ...choice, testAccess: isAdminTest ? true : false };
}

/**
 * Plan à mettre en évidence dans la feuille d'offres (choix, pas seulement actif).
 * @param {{ activePlan?: string, chosenPlan?: string }} args
 */
export function highlightPlanId({ activePlan, chosenPlan }) {
  const chosen = normalizePlan(chosenPlan);
  if (chosen && chosen !== "essentiel") return chosen;
  return normalizePlan(activePlan);
}

/**
 * @param {{
 *   activePlan: string,
 *   choice: BillingChoice,
 *   persistence: boolean,
 *   mollieReady: boolean,
 *   planSource?: string | null,
 * }} args
 */
export function billingStatusCopy({ activePlan, choice, persistence, mollieReady, planSource = null }) {
  const active = normalizePlan(activePlan);
  const chosen = normalizePlan(choice.chosenPlan);
  const activeName = getPlanDef(active).nom;
  const chosenName = getPlanDef(chosen).nom;
  const source = planSource ? String(planSource) : null;

  if (!persistence) {
    return {
      badgeLabel: chosenName,
      detail:
        chosen === "essentiel"
          ? "Offre Essentiel (aperçu local)"
          : `Aperçu local « ${chosenName} » — pas un abonnement payé`,
      nextStep: null,
      tone: /** @type {"neutral"|"pending"|"ok"|"warn"} */ (chosen === "essentiel" ? "neutral" : "pending"),
      testAccess: false,
    };
  }

  // Admin-test ≠ paid Mollie — obligatoire avant « Abonnement actif »
  if (source === "admin" && active !== "essentiel") {
    return {
      badgeLabel: "Pro test bêta",
      detail: `Accès test accordé par l’admin — ${activeName}. Aucun paiement.`,
      nextStep: null,
      tone: /** @type {"neutral"|"pending"|"ok"|"warn"} */ ("ok"),
      testAccess: true,
    };
  }

  if (active !== "essentiel" && (choice.choiceStatus === "active" || source === "mollie")) {
    return {
      badgeLabel: activeName,
      detail: `Abonnement actif : ${activeName}`,
      nextStep: null,
      tone: /** @type {"neutral"|"pending"|"ok"|"warn"} */ ("ok"),
      testAccess: false,
    };
  }

  if (choice.choiceStatus === "failed") {
    return {
      badgeLabel: activeName,
      detail: `Paiement échoué pour ${chosenName}. Droits : ${activeName}.`,
      nextStep: "Relance le paiement depuis l’abonnement, ou choisis Essentiel.",
      tone: /** @type {"neutral"|"pending"|"ok"|"warn"} */ ("warn"),
      testAccess: false,
    };
  }

  if (choice.choiceStatus === "canceled" || choice.choiceStatus === "expired") {
    return {
      badgeLabel: activeName,
      detail: `Paiement ${choice.choiceStatus === "expired" ? "expiré" : "annulé"} pour ${chosenName}. Droits : ${activeName}.`,
      nextStep: "Tu peux relancer un paiement ou rester sur Essentiel.",
      tone: /** @type {"neutral"|"pending"|"ok"|"warn"} */ ("warn"),
      testAccess: false,
    };
  }

  if (chosen !== "essentiel" && chosen !== active) {
    if (!mollieReady) {
      return {
        badgeLabel: activeName,
        detail: `Choix enregistré : ${chosenName}. Droits actifs : ${activeName}.`,
        nextStep: "Paiement Mollie à configurer — aucun droit Premium/Pro sans confirmation de paiement.",
        tone: /** @type {"neutral"|"pending"|"ok"|"warn"} */ ("pending"),
        testAccess: false,
      };
    }
    if (
      choice.choiceStatus === "checkout_pending" ||
      choice.choiceStatus === "awaiting_webhook" ||
      choice.choiceStatus === "selected"
    ) {
      return {
        badgeLabel: activeName,
        detail: `Choix : ${chosenName} — pas encore activé. Droits : ${activeName}.`,
        nextStep:
          choice.choiceStatus === "awaiting_webhook"
            ? "Paiement envoyé — activation dès confirmation Mollie (webhook)."
            : "Finalise le paiement Mollie pour activer cette offre.",
        tone: /** @type {"neutral"|"pending"|"ok"|"warn"} */ ("pending"),
        testAccess: false,
      };
    }
  }

  return {
    badgeLabel: activeName,
    detail: `Offre active : ${activeName}`,
    nextStep: null,
    tone: /** @type {"neutral"|"pending"|"ok"|"warn"} */ ("neutral"),
    testAccess: false,
  };
}

/**
 * Autorise d'enregistrer un choix (≠ activer des droits).
 * @param {string} requested
 */
export function canPersistPlanChoice(requested) {
  return PLAN_ORDER.includes(normalizePlan(requested));
}
