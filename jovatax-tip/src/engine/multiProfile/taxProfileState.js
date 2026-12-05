// @ts-check
import { situationById } from "./situations.js";
import { resolveActiveModules } from "./modules.js";
import { buildFiscalContext } from "./context.js";
import { getValue } from "../profile.js";

export const MAX_SECONDARY_SITUATIONS = 2;

/** Situations activables en V1 (parcours UI). */
export const V1_PRIMARY_PATHS = {
  independant: "independant",
  simplifie: "salarie",
  particulier: "particulier",
};

/**
 * Normalise l'onboarding persisté vers primarySituation + flags progressifs.
 * @param {Record<string, any>} onboarding
 */
export function normalizeOnboardingTax(onboarding = {}) {
  const flags = { ...onboarding.revenueFlags };
  const secondary = Array.isArray(onboarding.secondarySituations)
    ? onboarding.secondarySituations.filter(Boolean).slice(0, MAX_SECONDARY_SITUATIONS)
    : [];

  let primary = onboarding.primarySituation;
  if (!primary) {
    if (onboarding.profilType === "independant") primary = "independant";
    else if (onboarding.profilType === "proprietaire") primary = "immobilier";
    else if (onboarding.profilType === "particulier") primary = "particulier";
    else if (onboarding.profilType === "multi") {
      if (onboarding.nombreBiens > 0 && flags.complementPro) primary = "independant";
      else if (onboarding.nombreBiens > 0) primary = "immobilier";
      else if (onboarding.sousProfil === "chomeur" || onboarding.sousProfil === "demandeur_emploi") {
        primary = flags.complementPro ? "chomage_activite_accessoire" : "chomage_remplacement";
      } else if (onboarding.sousProfil === "pensionne" || onboarding.sousProfil === "retraite") {
        primary = "retraite";
      } else primary = "salarie";
    } else if (onboarding.sousProfil === "chomeur" || onboarding.sousProfil === "demandeur_emploi") {
      primary = flags.complementPro ? "chomage_activite_accessoire" : "chomage_remplacement";
    } else if (onboarding.sousProfil === "pensionne" || onboarding.sousProfil === "retraite") {
      primary = "retraite";
    } else if (onboarding.nombreBiens > 0) primary = "immobilier";
    else primary = "salarie";
  }

  if (onboarding.nombreBiens > 0 || onboarding.profilType === "proprietaire") flags.immobilier = true;
  if (secondary.includes("independant") || flags.complementPro) flags.complementPro = true;

  const taxYear = onboarding.taxYear || new Date().getFullYear();

  /** Étape UI pour reprise progressive (auth → … → complete). */
  const step = onboarding.step || (onboarding.complete ? "complete" : null);

  return {
    ...onboarding,
    profilType: onboarding.profilType,
    sousProfil: onboarding.sousProfil,
    nombreBiens: onboarding.nombreBiens ?? 0,
    primarySituation: primary,
    secondarySituations: secondary,
    revenueFlags: flags,
    taxYear,
    step,
    // Champs onboarding progressif U1 (persistance ; ne remplacent pas le legacy)
    flowVersion: onboarding.flowVersion ?? null,
    isIndependent: onboarding.isIndependent ?? null,
    independentRegime: onboarding.independentRegime ?? null,
    legalStructure: onboarding.legalStructure ?? null,
    entityIdentity: onboarding.entityIdentity ?? null,
    proSituation: onboarding.proSituation ?? null,
  };
}

/**
 * @param {Record<string, any>} onboarding
 * @param {import("../profile.js").TaxProfile} [fiscalProfile]
 */
export function buildTaxProfileState(onboarding = {}, fiscalProfile) {
  const ob = normalizeOnboardingTax(onboarding);
  const taxpayerType = fiscalProfile ? getValue(fiscalProfile, "activity.taxpayerType") : undefined;
  const { primarySituation, modules, revenueFlags } = resolveActiveModules({
    onboarding: ob,
    taxpayerType,
    nombreBiens: ob.nombreBiens,
  });

  const primaryMeta = situationById(primarySituation);
  const secondaryMeta = (ob.secondarySituations || [])
    .map((id) => situationById(id))
    .filter(Boolean);

  const fiscalCtx = buildFiscalContext({ profile: fiscalProfile, onboarding: ob });

  return {
    taxYear: ob.taxYear,
    primarySituation,
    secondarySituations: ob.secondarySituations || [],
    revenueFlags,
    modules,
    coverage: primaryMeta?.coverage || "PARTIAL",
    primaryLabel: primaryMeta?.label || primarySituation,
    secondaryLabels: secondaryMeta.map((s) => s.label),
    onemGuidance: fiscalCtx.onemGuidance,
    usesSelfEmployedWorkspace: modules.selfEmployedTax || modules.accounting,
    usesEmployeeWorkspace: modules.ippSalarie && !modules.selfEmployedTax,
    // U2 display — structure / régime (null pour comptes legacy)
    legalStructure: ob.legalStructure ?? null,
    independentRegime: ob.independentRegime ?? null,
    entityIdentity: ob.entityIdentity ?? null,
    isIndependent: ob.isIndependent ?? null,
  };
}

/**
 * Type contribuable pour le dashboard (situation primaire).
 * @param {ReturnType<typeof buildTaxProfileState>} state
 */
export function dashboardTaxpayerType(state) {
  if (state.modules.selfEmployedTax) return "independant";
  if (state.primarySituation === "particulier") return "particulier";
  return "salarie";
}
