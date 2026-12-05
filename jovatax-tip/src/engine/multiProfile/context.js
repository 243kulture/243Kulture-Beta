// @ts-check
import { getValue } from "../profile.js";
import { resolveActiveModules } from "./modules.js";
import { buildOnemGuidance } from "../social/onemGuidance.js";

/**
 * Contexte fiscal progressif pour Tax / Advisor / Assistant (sans modifier les moteurs IPP).
 * @param {{ profile?: import("../profile.js").TaxProfile, onboarding?: Record<string, any> }} input
 */
export function buildFiscalContext(input) {
  const onboarding = input.onboarding || {};
  const taxpayerType = getValue(input.profile || {}, "activity.taxpayerType");
  const { primarySituation, modules, revenueFlags } = resolveActiveModules({
    onboarding,
    taxpayerType,
    nombreBiens: onboarding.nombreBiens,
  });
  const onemGuidance = buildOnemGuidance({ modules, revenueFlags, primarySituation });
  return { primarySituation, modules, revenueFlags, onemGuidance };
}
