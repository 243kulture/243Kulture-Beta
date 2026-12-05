import {
  resolveConversationDepth,
  buildPersonalizedSituation,
  cappedFollowUps,
} from "./personalization/planConversationDepth.js";
// @ts-check
import { FEATURE_MIN_PLAN, catalogCanUse, normalizePlan, planAtLeast } from "../billing/planCatalog.js";

export { normalizePlan, planAtLeast, catalogCanUse as canUseFeature };

/** Which engine capabilities each plan unlocks — dérivé du catalogue central. */
export const FEATURES = Object.fromEntries(
  Object.entries(FEATURE_MIN_PLAN).map(([feature, minPlan]) => {
    const engines = {
      dashboard_estimate: "TaxEngine.computeDashboard",
      jovatax_check: "JovataxCheck.checkDocument",
      assistant_basic: "Chatbot (estimation, déductibilité, TVA, échéances)",
      assistant_premium: "PremiumAutonomy (scan dossier, impacts, mémoire confirmée, actions vérifiées)",
      assistant_memory: "AssistantMemory (faits confirmés, RLS)",
      advisor_alerts: "AdvisorEngine.advise (3 éléments, sans simulation)",
      advisor_full: "AdvisorEngine.advise (complet, avec simulations chiffrées)",
      simulations: "SimulationEngine.simulate",
      ipp_detail: "IPPEngine.computeIPP (détail des étapes)",
      invoice_understanding: "OCR + parse facture/dépense",
      light_personalization: "Personalization light",
      reports_basic: "Reports CSV",
      reports_excel_pdf: "Reports Excel+PDF",
      payment_reminders: "Payment reminders (provider réel)",
      payment_tracking: "Payment tracking (sources réelles)",
      delegation: "Pro+ temporary autonomy grant",
      accountant_exchange: "Accountant messaging",
      autonomous_financial: "Autonomous financial ops (confirm gates)",
    };
    return [
      feature,
      {
        minPlan,
        plans: /** @type {import("../billing/planCatalog.js").PlanId[]} */ (
          ["essentiel", "standard", "standard_plus", "pro_69", "pro_plus", "entreprise"].filter((p) =>
            planAtLeast(p, minPlan)
          )
        ),
        engine: engines[feature] || feature,
      },
    ];
  })
);

/**
 * @param {string} plan
 * @param {keyof typeof FEATURES | string} feature
 */
export const canUse = (plan, feature) => {
  if (!(feature in FEATURES) && !(feature in FEATURE_MIN_PLAN)) return false;
  return catalogCanUse(plan, /** @type {keyof typeof FEATURE_MIN_PLAN} */ (feature));
};

/**
 * Engine options. Strict mode (parameters to confirm → professional check) is reserved
 * for accountant review, not tied to a plan.
 * @param {string} _plan @param {{ accountantReview?: boolean }} [o]
 */
export const engineOptions = (_plan, o = {}) => ({ strict: !!o.accountantReview });

/** @param {string | null | undefined} plan */
export function isPaidPlan(plan) {
  return planAtLeast(plan, "standard");
}

/** Ancien « Premium » UI = Standard Plus ou plus. */
export function isPremiumTier(plan) {
  return planAtLeast(plan, "standard_plus");
}

export { resolveConversationDepth, buildPersonalizedSituation, cappedFollowUps };
