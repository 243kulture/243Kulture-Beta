// @ts-check
/**
 * Light CRM pipeline — Business / Entreprise uniquement.
 * Stages: lead → devis → signed → invoice.
 *
 * Explicitement HORS scope (pas d'Odoo full) :
 * - stock / inventaire
 * - POS / caisse
 * - payroll / paie
 * - manufacturing / MRP
 * - e-commerce
 *
 * Multi-entity : stub uniquement si déjà présent ailleurs — ce module n'en invente pas.
 */
import { canUseLightCrm } from "./quoteSignatureAccess.js";
import { normalizePlan, planAtLeast } from "./planCatalog.js";

/** @typedef {"lead"|"devis"|"signed"|"invoice"} LightCrmStage */

export const LIGHT_CRM_STAGES = /** @type {const} */ (["lead", "devis", "signed", "invoice"]);

/** Modules Odoo-like volontairement absents. */
export const LIGHT_CRM_EXCLUDED_MODULES = /** @type {const} */ ([
  "stock",
  "inventory",
  "pos",
  "point_of_sale",
  "payroll",
  "paie",
  "hr_payroll",
  "mrp",
  "manufacturing",
  "ecommerce",
]);

/**
 * @param {string | null | undefined} plan
 */
export function lightCrmAvailable(plan) {
  return canUseLightCrm(plan);
}

/**
 * Profondeur CRM : Business vs Entreprise (même pipeline, Entreprise = multi-dossier label only).
 * @param {string | null | undefined} plan
 * @returns {"locked"|"business"|"entreprise"}
 */
export function lightCrmDepth(plan) {
  if (!canUseLightCrm(plan)) return "locked";
  const p = normalizePlan(plan);
  if (p === "entreprise" || planAtLeast(p, "entreprise")) return "entreprise";
  return "business";
}

/**
 * @param {string | null | undefined} stage
 * @returns {stage is LightCrmStage}
 */
export function isLightCrmStage(stage) {
  return LIGHT_CRM_STAGES.includes(/** @type {LightCrmStage} */ (stage));
}

/**
 * Avance d'une étape (lead→…→invoice). Refuse modules exclus et plans insuffisants.
 * Pure — ne mute pas ; retourne copie.
 *
 * @param {{
 *   plan: string,
 *   record: {
 *     id?: string,
 *     stage?: string,
 *     clientName?: string,
 *     quoteId?: string | null,
 *     invoiceId?: string | null,
 *     history?: any[],
 *   },
 *   toStage: LightCrmStage,
 *   at?: string,
 *   quoteId?: string | null,
 *   invoiceId?: string | null,
 * }} input
 */
export function advanceLightCrmStage(input) {
  if (!lightCrmAvailable(input.plan)) {
    return {
      ok: false,
      reason: "PLAN_REQUIRED",
      message: "Le pipeline commercial léger est réservé à Business / Entreprise.",
    };
  }
  if (!isLightCrmStage(input.toStage)) {
    return { ok: false, reason: "INVALID_STAGE", message: "Étape pipeline invalide." };
  }

  const current = isLightCrmStage(input.record?.stage) ? input.record.stage : "lead";
  const fromIdx = LIGHT_CRM_STAGES.indexOf(current);
  const toIdx = LIGHT_CRM_STAGES.indexOf(input.toStage);
  if (toIdx < fromIdx) {
    return {
      ok: false,
      reason: "STAGE_REGRESSION",
      message: `Impossible de revenir de ${current} vers ${input.toStage}.`,
    };
  }
  if (toIdx > fromIdx + 1) {
    return {
      ok: false,
      reason: "STAGE_SKIP",
      message: `Passez par ${LIGHT_CRM_STAGES[fromIdx + 1]} avant ${input.toStage}.`,
    };
  }

  if (input.toStage === "devis" && !(input.quoteId || input.record?.quoteId)) {
    return {
      ok: false,
      reason: "MISSING_QUOTE",
      message: "Lier un devis (Q-*) pour passer en étape devis.",
    };
  }
  if (input.toStage === "signed" && current !== "devis" && current !== "signed") {
    return { ok: false, reason: "NEED_DEVIS", message: "Le devis doit être créé avant signature." };
  }
  if (input.toStage === "invoice" && !(input.invoiceId || input.record?.invoiceId)) {
    return {
      ok: false,
      reason: "MISSING_INVOICE",
      message: "Lier une facture (F-*) pour clôturer le pipeline.",
    };
  }

  const at = input.at || new Date().toISOString();
  const next = {
    ...input.record,
    stage: input.toStage,
    quoteId: input.quoteId ?? input.record?.quoteId ?? null,
    invoiceId: input.invoiceId ?? input.record?.invoiceId ?? null,
    depth: lightCrmDepth(input.plan),
    excludedModules: [...LIGHT_CRM_EXCLUDED_MODULES],
    history: [
      ...(input.record?.history || []),
      {
        at,
        type: "crm_stage",
        from: current,
        to: input.toStage,
        detail: `${current} → ${input.toStage}`,
      },
    ],
  };

  return { ok: true, record: next };
}

/**
 * Crée un lead pipeline (Business+).
 * @param {{ plan: string, clientName: string, id?: string }} input
 */
export function createLightCrmLead(input) {
  if (!lightCrmAvailable(input.plan)) {
    return {
      ok: false,
      reason: "PLAN_REQUIRED",
      message: "Le pipeline commercial léger est réservé à Business / Entreprise.",
    };
  }
  const name = String(input.clientName || "").trim();
  if (!name) {
    return { ok: false, reason: "MISSING_CLIENT", message: "Nom du prospect requis." };
  }
  const id = input.id || `L-${Date.now().toString(36)}`;
  return {
    ok: true,
    record: {
      id,
      clientName: name,
      stage: /** @type {LightCrmStage} */ ("lead"),
      quoteId: null,
      invoiceId: null,
      depth: lightCrmDepth(input.plan),
      excludedModules: [...LIGHT_CRM_EXCLUDED_MODULES],
      history: [{ at: new Date().toISOString(), type: "crm_created", detail: "lead" }],
    },
  };
}

/**
 * Garde-fou : refuse toute demande d'activer un module exclu.
 * @param {string} moduleId
 */
export function assertLightCrmModuleAllowed(moduleId) {
  const id = String(moduleId || "")
    .trim()
    .toLowerCase();
  if (LIGHT_CRM_EXCLUDED_MODULES.some((m) => m === id || id.includes(m))) {
    return {
      ok: false,
      reason: "MODULE_EXCLUDED",
      message: `Module « ${moduleId} » hors périmètre Jovatax (pipeline commercial léger uniquement — pas stock/POS/paie).`,
    };
  }
  return { ok: true };
}
