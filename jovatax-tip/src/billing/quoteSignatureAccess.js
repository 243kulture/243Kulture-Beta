// @ts-check
/**
 * Gates plan + rôle pour devis / signature / trail / conversion.
 * Orthogonal au GateEngine fiscal (écritures) — n'y touche pas.
 * Hide-grey : hash / codes internes via legalDevChrome côté UI.
 */
import { catalogCanUse, normalizePlan, planAtLeast, getPlanDef } from "./planCatalog.js";
import {
  hasCabinetRole,
  resolveCabinetRoles,
} from "../comptable/roles.js";

/** @typedef {import("../comptable/roles.js").CabinetRole} CabinetRole */
/** @typedef {"simple"|"canvas"} QuoteAcceptMode */

/**
 * Mode d'acceptation selon le plan.
 * Free/Starter → bouton simple ; Plus+ → canvas signature P0.
 * @param {string | null | undefined} plan
 * @returns {QuoteAcceptMode}
 */
export function quoteAcceptMode(plan) {
  if (catalogCanUse(plan, "quote_canvas_signature")) return "canvas";
  return "simple";
}

/** @param {string | null | undefined} plan */
export function canCreateQuote(plan) {
  return catalogCanUse(plan, "quote_create");
}

/** @param {string | null | undefined} plan */
export function canSimpleAcceptQuote(plan) {
  return catalogCanUse(plan, "quote_simple_accept");
}

/** @param {string | null | undefined} plan */
export function canUseCanvasSignature(plan) {
  return catalogCanUse(plan, "quote_canvas_signature");
}

/** @param {string | null | undefined} plan */
export function canViewQuoteHashTrail(plan) {
  return catalogCanUse(plan, "quote_hash_trail");
}

/** @param {string | null | undefined} plan */
export function canConvertQuoteToInvoice(plan) {
  return catalogCanUse(plan, "quote_convert_invoice");
}

/** Relances devis (Pro+) — distinct des relances paiement Business. */
export function canUseQuoteReminders(plan) {
  return catalogCanUse(plan, "quote_reminders");
}

/** Light CRM Business/Entreprise only. */
export function canUseLightCrm(plan) {
  return catalogCanUse(plan, "light_crm_pipeline");
}

/**
 * CLIENT signe / voit ses devis ; ACCOUNTANT lit trail + valide ; SUPER_ADMIN tout.
 * @param {CabinetRole[] | null | undefined} roles
 * @param {"sign"|"view_own"|"view_trail"|"validate_trail"|"convert"|"admin_all"} action
 */
export function roleAllowsQuoteAction(roles, action) {
  const r = Array.isArray(roles) ? roles : [];
  if (hasCabinetRole(r, "SUPER_ADMIN")) return true;
  switch (action) {
    case "sign":
    case "view_own":
      return hasCabinetRole(r, "CLIENT");
    case "view_trail":
    case "validate_trail":
      return hasCabinetRole(r, "ACCOUNTANT") || hasCabinetRole(r, "CLIENT");
    case "convert":
      // Conversion métier = propriétaire dossier (CLIENT) ou admin
      return hasCabinetRole(r, "CLIENT");
    case "admin_all":
      return false;
    default:
      return false;
  }
}

/**
 * Le CLIENT ne signe que ses propres devis (ownerUserId / signerUserId / userId match).
 * SUPER_ADMIN bypass ; ACCOUNTANT ne signe pas à la place du client.
 * @param {{
 *   roles?: CabinetRole[] | null,
 *   userId?: string | null,
 *   quote?: { ownerUserId?: string | null, userId?: string | null, clientUserId?: string | null } | null,
 * }} input
 */
export function canSignThisQuote(input = {}) {
  const roles = input.roles || [];
  if (hasCabinetRole(roles, "SUPER_ADMIN")) return true;
  if (!roleAllowsQuoteAction(roles, "sign")) return false;
  const uid = input.userId || null;
  if (!uid) return hasCabinetRole(roles, "CLIENT"); // local / tip sans owner → CLIENT ok
  const owner =
    input.quote?.ownerUserId || input.quote?.userId || input.quote?.clientUserId || null;
  if (!owner) return true; // devis tip sans owner attaché
  return owner === uid;
}

/**
 * Trail hash : plan Pro+ ET rôle (CLIENT own / ACCOUNTANT / SUPER_ADMIN).
 * @param {{
 *   plan?: string | null,
 *   roles?: CabinetRole[] | null,
 *   userId?: string | null,
 *   quote?: { ownerUserId?: string | null, userId?: string | null, clientUserId?: string | null } | null,
 * }} input
 */
export function canReadAcceptanceTrail(input = {}) {
  if (!canViewQuoteHashTrail(input.plan)) return false;
  const roles = input.roles || [];
  if (hasCabinetRole(roles, "SUPER_ADMIN")) return true;
  if (hasCabinetRole(roles, "ACCOUNTANT")) return true;
  if (!hasCabinetRole(roles, "CLIENT")) return false;
  return canSignThisQuote({ roles, userId: input.userId, quote: input.quote });
}

/**
 * Validation trail comptable (lecture + marqueur validé) — ACCOUNTANT / SUPER_ADMIN.
 * @param {CabinetRole[] | null | undefined} roles
 * @param {string | null | undefined} plan
 */
export function canValidateAcceptanceTrail(roles, plan) {
  if (!canViewQuoteHashTrail(plan)) return false;
  const r = Array.isArray(roles) ? roles : [];
  return hasCabinetRole(r, "ACCOUNTANT") || hasCabinetRole(r, "SUPER_ADMIN");
}

/**
 * Décision d'accès UI/API pour une action devis.
 * @param {{
 *   plan?: string | null,
 *   roles?: CabinetRole[] | null,
 *   userId?: string | null,
 *   quote?: any,
 *   action: "create"|"accept"|"convert"|"view_trail"|"validate_trail"|"remind"|"light_crm",
 * }} input
 */
export function gateQuoteAction(input) {
  const plan = input.plan;
  const roles = input.roles || resolveCabinetRoles({ authenticated: true });
  const upgrade = (minPlan) => {
    const def = getPlanDef(minPlan);
    return {
      ok: false,
      reason: "PLAN_REQUIRED",
      message: `Disponible à partir de ${def.nom} (${def.prix} €/mois).`,
      minPlan,
    };
  };

  switch (input.action) {
    case "create":
      if (!canCreateQuote(plan)) return upgrade("essentiel");
      if (!roleAllowsQuoteAction(roles, "view_own") && !hasCabinetRole(roles, "SUPER_ADMIN")) {
        return { ok: false, reason: "ROLE_DENIED", message: "Réservé au titulaire du dossier." };
      }
      return { ok: true, mode: null };

    case "accept": {
      if (!canSimpleAcceptQuote(plan)) return upgrade("essentiel");
      if (!canSignThisQuote({ roles, userId: input.userId, quote: input.quote })) {
        return {
          ok: false,
          reason: "ROLE_DENIED",
          message: "Seul le client titulaire (ou l'admin) peut accepter ce devis.",
        };
      }
      const mode = quoteAcceptMode(plan);
      if (mode === "canvas" && !canUseCanvasSignature(plan)) return upgrade("standard_plus");
      return { ok: true, mode };
    }

    case "convert":
      if (!canConvertQuoteToInvoice(plan)) return upgrade("pro_69");
      if (!roleAllowsQuoteAction(roles, "convert") && !hasCabinetRole(roles, "SUPER_ADMIN")) {
        return { ok: false, reason: "ROLE_DENIED", message: "Conversion réservée au titulaire du dossier." };
      }
      return { ok: true, mode: null };

    case "view_trail":
      if (!canReadAcceptanceTrail({ plan, roles, userId: input.userId, quote: input.quote })) {
        if (!canViewQuoteHashTrail(plan)) return upgrade("pro_69");
        return { ok: false, reason: "ROLE_DENIED", message: "Trail d'acceptation non accessible." };
      }
      return { ok: true, mode: null };

    case "validate_trail":
      if (!canValidateAcceptanceTrail(roles, plan)) {
        if (!canViewQuoteHashTrail(plan)) return upgrade("pro_69");
        return {
          ok: false,
          reason: "ROLE_DENIED",
          message: "Validation du trail réservée au comptable ou à l'admin.",
        };
      }
      return { ok: true, mode: null };

    case "remind":
      if (!canUseQuoteReminders(plan)) return upgrade("pro_69");
      return { ok: true, mode: null };

    case "light_crm":
      if (!canUseLightCrm(plan)) return upgrade("pro_plus");
      return { ok: true, mode: null };

    default:
      return { ok: false, reason: "UNKNOWN_ACTION", message: "Action devis inconnue." };
  }
}

/**
 * CTA upgrade soft (hide-grey : pas de jargon interne).
 * @param {string | null | undefined} plan
 * @param {keyof import("./planCatalog.js").FEATURE_MIN_PLAN | string} feature
 */
export function quoteFeatureUpgradeHint(plan, feature) {
  const p = normalizePlan(plan);
  if (feature === "quote_canvas_signature" && !planAtLeast(p, "standard_plus")) {
    const def = getPlanDef("standard_plus");
    return `Signature à l'écran incluse dès ${def.nom} (${def.prix} €/mois).`;
  }
  if (
    (feature === "quote_hash_trail" ||
      feature === "quote_convert_invoice" ||
      feature === "quote_reminders") &&
    !planAtLeast(p, "pro_69")
  ) {
    const def = getPlanDef("pro_69");
    return `Trail, conversion devis→facture et relances dès ${def.nom} (${def.prix} €/mois).`;
  }
  if (feature === "light_crm_pipeline" && !planAtLeast(p, "pro_plus")) {
    const def = getPlanDef("pro_plus");
    return `Pipeline commercial léger (lead→devis→signé→facture) dès ${def.nom}.`;
  }
  return null;
}

export { resolveCabinetRoles, hasCabinetRole };
