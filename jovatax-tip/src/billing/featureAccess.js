// @ts-check
/**
 * Server-first feature enforcement for tip capabilities.
 * Maps NEW product surfaces onto EXISTING FEATURE_MIN_PLAN keys only —
 * no new pricing tiers, no subscription recreation, no UI-only bypass.
 *
 * Logical → existing catalog permission:
 *   company_custom_chart  → reports_basic          (Plus standard_plus / 29 €)
 *   invoice_ocr_batch     → invoice_understanding  (Standard)
 *   quote_sale_draft      → quote_convert_invoice  (Pro 69)
 *   advanced_ai_assist    → assistant_premium      (Plus) + AI quota
 */
import {
  catalogCanUse,
  FEATURE_MIN_PLAN,
  PLAN_CATALOG,
  normalizePlan,
  getPlanDef,
} from "./planCatalog.js";
import {
  effectivePlan,
  effectivePlanWithServer,
} from "./planAccess.js";
import { computeQuotaStatus } from "./aiQuota.js";

/** @typedef {keyof typeof FEATURE_MIN_PLAN} CatalogFeature */

/**
 * Stable aliases → existing catalog keys (never invent min-plans here).
 * @type {Readonly<Record<string, CatalogFeature>>}
 */
export const FEATURE_ALIAS_TO_CATALOG = Object.freeze({
  company_custom_chart: "reports_basic",
  invoice_ocr_batch: "invoice_understanding",
  quote_sale_draft: "quote_convert_invoice",
  advanced_ai_assist: "assistant_premium",
  assistant_deep: "assistant_deep_memory",
});

/**
 * Resolve alias or pass-through if already a catalog feature.
 * @param {string} featureOrAlias
 * @returns {CatalogFeature | null}
 */
export function resolveCatalogFeature(featureOrAlias) {
  const raw = String(featureOrAlias || "").trim();
  if (!raw) return null;
  if (raw in FEATURE_ALIAS_TO_CATALOG) {
    return FEATURE_ALIAS_TO_CATALOG[raw];
  }
  if (raw in FEATURE_MIN_PLAN) {
    return /** @type {CatalogFeature} */ (raw);
  }
  return null;
}

/**
 * Effective plan: server RPC wins when present (anti UI toggle).
 * @param {{
 *   plan?: string,
 *   profileRow?: { plan?: string, plan_source?: string, subscription_status?: string } | null,
 *   serverPlan?: { plan?: string, premium?: boolean, server?: boolean, paid?: boolean } | null,
 * }} ctx
 */
export function resolveAccessPlan(ctx = {}) {
  if (ctx.serverPlan?.server) {
    return effectivePlanWithServer(ctx.profileRow || { plan: ctx.plan }, ctx.serverPlan);
  }
  if (ctx.profileRow) {
    return effectivePlan(ctx.profileRow);
  }
  return normalizePlan(ctx.plan);
}

/**
 * Enforce catalog permission. Call from engines / RPC mirrors — not UI alone.
 * @param {string} featureOrAlias
 * @param {{
 *   plan?: string,
 *   profileRow?: any,
 *   serverPlan?: any,
 *   requireQuota?: boolean,
 *   localExchanges?: any[],
 * }} [ctx]
 */
export function assertCatalogFeature(featureOrAlias, ctx = {}) {
  const catalogFeature = resolveCatalogFeature(featureOrAlias);
  if (!catalogFeature) {
    return {
      ok: false,
      reason: "UNKNOWN_FEATURE",
      message: "Permission catalogue inconnue — refus serveur.",
      plan: normalizePlan(ctx.plan),
      catalogFeature: null,
      minPlan: null,
      minPrice: null,
    };
  }

  const plan = resolveAccessPlan(ctx);
  const minPlan = FEATURE_MIN_PLAN[catalogFeature];
  const minDef = getPlanDef(minPlan);
  const allowed = catalogCanUse(plan, catalogFeature);

  if (!allowed) {
    return {
      ok: false,
      reason: "PLAN_GATE",
      message: `Réservé au plan ${minDef.nom} (${minDef.prix} €) ou supérieur — enforcement catalogue (pas de bypass UI).`,
      plan,
      catalogFeature,
      minPlan,
      minPrice: minDef.prix,
      featureAlias: featureOrAlias !== catalogFeature ? featureOrAlias : null,
    };
  }

  /** Advanced AI / premium assistant: respect AI quotas (Free essentials only). */
  if (
    ctx.requireQuota === true ||
    catalogFeature === "assistant_premium" ||
    catalogFeature === "assistant_deep_memory"
  ) {
    const quota = computeQuotaStatus(ctx.localExchanges || [], plan);
    if (quota.atLimit) {
      return {
        ok: false,
        reason: "QUOTA_EXCEEDED",
        message: quota.message,
        plan,
        catalogFeature,
        minPlan,
        minPrice: minDef.prix,
        quota,
      };
    }
    return {
      ok: true,
      plan,
      catalogFeature,
      minPlan,
      minPrice: minDef.prix,
      quota,
    };
  }

  return {
    ok: true,
    plan,
    catalogFeature,
    minPlan,
    minPrice: minDef.prix,
  };
}

/** @param {string} featureOrAlias @param {any} [ctx] */
export function canAccessCatalogFeature(featureOrAlias, ctx = {}) {
  return assertCatalogFeature(featureOrAlias, ctx).ok;
}

/** Confirmed catalog prices (read-only; never mutate). */
export function catalogPriceSnapshot() {
  return {
    essentiel: PLAN_CATALOG.essentiel.prix,
    standard: PLAN_CATALOG.standard.prix,
    standard_plus: PLAN_CATALOG.standard_plus.prix,
    pro_69: PLAN_CATALOG.pro_69.prix,
    pro_plus: PLAN_CATALOG.pro_plus.prix,
    entreprise: PLAN_CATALOG.entreprise.prix,
  };
}
