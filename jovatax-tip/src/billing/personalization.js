// @ts-check
import { getPlanDef, normalizePlan } from "./planCatalog.js";

/**
 * Niveaux de personnalisation par plan.
 * Mémoire conversationnelle ≠ ledger officiel.
 */

/** @type {Record<string, { label: string, usesProfile: boolean, usesConfirmedFacts: boolean, usesAccountingData: boolean, usesAdvancedEngine: boolean }>} */
export const PERSONALIZATION_LEVELS = {
  none: {
    label: "Aucune",
    usesProfile: false,
    usesConfirmedFacts: false,
    usesAccountingData: false,
    usesAdvancedEngine: false,
  },
  limited: {
    label: "Limitée",
    usesProfile: true,
    usesConfirmedFacts: false,
    usesAccountingData: false,
    usesAdvancedEngine: false,
  },
  light: {
    label: "Légère (profil)",
    usesProfile: true,
    usesConfirmedFacts: true,
    usesAccountingData: false,
    usesAdvancedEngine: false,
  },
  full: {
    label: "Complète (données autorisées)",
    usesProfile: true,
    usesConfirmedFacts: true,
    usesAccountingData: true,
    usesAdvancedEngine: true,
  },
  advanced: {
    label: "Avancée Pro+",
    usesProfile: true,
    usesConfirmedFacts: true,
    usesAccountingData: true,
    usesAdvancedEngine: true,
  },
};

/** @param {string | null | undefined} plan */
export function personalizationForPlan(plan) {
  const level = getPlanDef(plan).personalization;
  return { level, plan: normalizePlan(plan), ...PERSONALIZATION_LEVELS[level] };
}

/** @param {string | null | undefined} plan */
export function personalizationLevel(plan) {
  return getPlanDef(plan).personalization;
}

/** Données comptables autorisées selon le plan (full / advanced uniquement). */
export function mayUseAccountingData(plan) {
  return !!personalizationForPlan(plan).usesAccountingData;
}

/**
 * Construit le contexte assistant selon le plan — sans inventer de données.
 * @param {{ plan: string, profile?: any, memory?: { confirmed_facts?: any, preferences?: any } | null, accounting?: { factures?: any[], depenses?: any[] } | null, missingAsk?: boolean }} input
 */
export function buildPersonalizationContext(input) {
  const p = personalizationForPlan(input.plan);
  /** @type {Record<string, any>} */
  const ctx = {
    plan: p.plan,
    level: p.level,
    disclaimer: "Mémoire conversationnelle ≠ ledger officiel ni déclaration fiscale.",
    confidencePolicy: "CONFIRMED vs ESTIMATE — demander si manquant",
    profile: null,
    confirmedFacts: null,
    preferences: null,
    accountingSummary: null,
    asks: /** @type {string[]} */ ([]),
  };

  if (p.usesProfile && input.profile) {
    ctx.profile = input.profile;
  } else if (p.usesProfile && !input.profile) {
    ctx.asks.push("Complète ton profil pour une réponse plus adaptée.");
  }

  if (p.usesConfirmedFacts && input.memory) {
    ctx.confirmedFacts = input.memory.confirmed_facts || {};
    ctx.preferences = input.memory.preferences || {};
  }

  if (p.usesAccountingData && input.accounting) {
    const factures = input.accounting.factures || [];
    const depenses = input.accounting.depenses || [];
    ctx.accountingSummary = {
      invoiceCount: factures.length,
      expenseCount: depenses.length,
      // pas de montants inventés — uniquement des agrégats des données fournies
      source: "user_workspace",
    };
  } else if (p.usesAccountingData && !input.accounting) {
    ctx.asks.push("Autorise l'accès aux données comptables pour une analyse personnalisée.");
  }

  if (input.missingAsk !== false && ctx.asks.length === 0 && !ctx.profile && p.level !== "none") {
    ctx.asks.push("Il me manque des informations — précise ou complète ton profil.");
  }

  return ctx;
}

/**
 * Marque une valeur comme CONFIRMED ou ESTIMATE.
 * @param {any} value
 * @param {"CONFIRMED"|"ESTIMATE"|"MISSING"} confidence
 */
export function taggedValue(value, confidence) {
  return { value, confidence, officialLedger: false };
}
