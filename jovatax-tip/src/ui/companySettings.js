// @ts-check
/**
 * Paramètres entreprise / structure (Phase 1 · Étape 3).
 * Source de vérité seller = fiscal_profile identity.* ;
 * miroir léger onboarding.entityIdentity { name, bce }.
 */

import { getValue, setField } from "../engine/profile.js";
import { LEGAL_STRUCTURE_TO_FORM } from "./onboarding/progressiveFlow.js";
import { normalizeLegalStructure, structureDisplayCopy } from "./workspaceNav.js";

/** Clés profil utilisées par Peppol / facturation. */
export const COMPANY_IDENTITY_PATHS = /** @type {const} */ ([
  "identity.legalName",
  "identity.enterpriseNumber",
  "identity.vatNumber",
  "identity.addressStreet",
  "identity.addressPostal",
  "identity.addressCity",
  "identity.contactEmail",
  "identity.contactPhone",
]);

/**
 * @typedef {{
 *   legalName: string,
 *   enterpriseNumber: string,
 *   vatNumber: string,
 *   addressStreet: string,
 *   addressPostal: string,
 *   addressCity: string,
 *   contactEmail: string,
 *   contactPhone: string,
 * }} CompanyForm
 */

/**
 * Champs UI adaptés à la structure — tous optionnels à la saisie
 * (Peppol exige BCE+adresse seulement à l’émission).
 * @param {unknown} legalStructure
 */
export function companyFieldsForStructure(legalStructure) {
  const s = normalizeLegalStructure(legalStructure);
  const copy = structureDisplayCopy(s);
  const nameLabel =
    s === "societe" ? "Dénomination sociale" : s === "asbl" ? "Dénomination de l’ASBL" : "Nom / dénomination";
  const nameHint =
    s === "pp"
      ? "Nom sous lequel tu factures (peut différer de ton prénom)."
      : "Nom légal tel qu’au BCE — réutilisé sur les factures.";
  const bceRequiredHint =
    s === "societe"
      ? "Recommandé pour facturer et Peppol."
      : s === "asbl"
        ? "Optionnel tant que tu n’émets pas via Peppol."
        : "Optionnel si tu n’es pas encore enregistré / assujetti.";

  return {
    structure: s,
    structureLabel: copy.label,
    title: s === "asbl" ? "Paramètres — Association" : s === "societe" ? "Paramètres — Société" : "Paramètres — Entreprise",
    subtitle: `Infos ${copy.shortLabel} pour facturation — tu ne les re-saisiras pas à chaque facture.`,
    fields: [
      { key: "legalName", label: nameLabel, hint: nameHint, autoComplete: "organization", required: false },
      {
        key: "enterpriseNumber",
        label: "N° BCE / entreprise",
        hint: bceRequiredHint,
        placeholder: "BE0123.456.789",
        autoComplete: "off",
        required: false,
      },
      {
        key: "vatNumber",
        label: "N° TVA",
        hint: "Optionnel — si vide, le n° BCE sert de repli pour Peppol.",
        placeholder: "BE0123.456.789",
        autoComplete: "off",
        required: false,
      },
      {
        key: "addressStreet",
        label: "Adresse (rue et n°)",
        hint: "Adresse de facturation / siège.",
        autoComplete: "street-address",
        required: false,
      },
      {
        key: "addressPostal",
        label: "Code postal",
        autoComplete: "postal-code",
        required: false,
      },
      {
        key: "addressCity",
        label: "Ville",
        autoComplete: "address-level2",
        required: false,
      },
      {
        key: "contactEmail",
        label: "E-mail de contact (facturation)",
        hint: "Optionnel — contact figurant sur tes pièces.",
        autoComplete: "email",
        type: "email",
        required: false,
      },
      {
        key: "contactPhone",
        label: "Téléphone (facturation)",
        hint: "Optionnel.",
        autoComplete: "tel",
        type: "tel",
        required: false,
      },
    ],
  };
}

/** @returns {CompanyForm} */
export function emptyCompanyForm() {
  return {
    legalName: "",
    enterpriseNumber: "",
    vatNumber: "",
    addressStreet: "",
    addressPostal: "",
    addressCity: "",
    contactEmail: "",
    contactPhone: "",
  };
}

/**
 * Lit le formulaire depuis profil + miroir onboarding (entityIdentity).
 * @param {any} profile
 * @param {{ name?: string|null, bce?: string|null }|null|undefined} entityIdentity
 * @returns {CompanyForm}
 */
export function readCompanyForm(profile, entityIdentity) {
  const fromProfile = {
    legalName: String(getValue(profile, "identity.legalName", "") || ""),
    enterpriseNumber: String(getValue(profile, "identity.enterpriseNumber", "") || ""),
    vatNumber: String(getValue(profile, "identity.vatNumber", "") || ""),
    addressStreet: String(getValue(profile, "identity.addressStreet", "") || ""),
    addressPostal: String(getValue(profile, "identity.addressPostal", "") || ""),
    addressCity: String(getValue(profile, "identity.addressCity", "") || ""),
    contactEmail: String(getValue(profile, "identity.contactEmail", "") || ""),
    contactPhone: String(getValue(profile, "identity.contactPhone", "") || ""),
  };
  return {
    ...fromProfile,
    legalName: fromProfile.legalName || String(entityIdentity?.name || ""),
    enterpriseNumber: fromProfile.enterpriseNumber || String(entityIdentity?.bce || ""),
  };
}

/**
 * Applique le formulaire sur le profil fiscal (immutable).
 * @param {any} profile
 * @param {Partial<CompanyForm>} form
 * @param {{ source?: import("../engine/profile.js").ProfileField["source"], legalStructure?: string|null }} [meta]
 */
export function applyCompanyForm(profile, form, meta = {}) {
  const source = meta.source || "user";
  let next = profile || {};
  /** @type {Array<[keyof CompanyForm, string]>} */
  const pairs = [
    ["legalName", "identity.legalName"],
    ["enterpriseNumber", "identity.enterpriseNumber"],
    ["vatNumber", "identity.vatNumber"],
    ["addressStreet", "identity.addressStreet"],
    ["addressPostal", "identity.addressPostal"],
    ["addressCity", "identity.addressCity"],
    ["contactEmail", "identity.contactEmail"],
    ["contactPhone", "identity.contactPhone"],
  ];
  for (const [key, path] of pairs) {
    if (form[key] === undefined) continue;
    const raw = form[key];
    const value = typeof raw === "string" ? raw.trim() || null : raw ?? null;
    next = setField(next, path, value, { source });
  }
  const structure = normalizeLegalStructure(meta.legalStructure);
  if (structure && LEGAL_STRUCTURE_TO_FORM[structure]) {
    next = setField(next, "activity.legalForm", LEGAL_STRUCTURE_TO_FORM[structure], { source });
  }
  return next;
}

/**
 * Miroir onboarding pour société / ASBL (et PP si nom/BCE saisis).
 * @param {Partial<CompanyForm>} form
 * @returns {{ name: string|null, bce: string|null }}
 */
export function entityIdentityFromForm(form) {
  const name = String(form.legalName || "").trim() || null;
  const bce = String(form.enterpriseNumber || "").trim() || null;
  return { name, bce };
}

/**
 * Si le profil n’a pas encore d’identité seller, injecte entityIdentity U1.
 * Ne touche pas aux champs déjà renseignés (préserve données existantes).
 * @param {any} profile
 * @param {{ name?: string|null, bce?: string|null }|null|undefined} entityIdentity
 * @param {{ legalStructure?: string|null }} [meta]
 */
export function seedIdentityFromEntity(profile, entityIdentity, meta = {}) {
  if (!entityIdentity?.name && !entityIdentity?.bce) return profile;
  const hasName = !!getValue(profile, "identity.legalName");
  const hasBce = !!getValue(profile, "identity.enterpriseNumber");
  if (hasName && hasBce) return profile;
  /** @type {Partial<CompanyForm>} */
  const patch = {};
  if (!hasName && entityIdentity.name) patch.legalName = String(entityIdentity.name);
  if (!hasBce && entityIdentity.bce) patch.enterpriseNumber = String(entityIdentity.bce);
  if (!Object.keys(patch).length) return profile;
  return applyCompanyForm(profile, patch, {
    source: "onboarding",
    legalStructure: meta.legalStructure ?? null,
  });
}

/**
 * Overlay vendeur pour Peppol / factures — profil d’abord, puis entityIdentity, puis fallback display.
 * @param {any} profile
 * @param {{ name?: string|null, bce?: string|null }|null|undefined} entityIdentity
 * @param {string} [displayFallback]
 */
export function resolveSellerOverlay(profile, entityIdentity, displayFallback = "") {
  const form = readCompanyForm(profile, entityIdentity);
  return {
    name: form.legalName || displayFallback || undefined,
    enterpriseNumber: form.enterpriseNumber || undefined,
    vatNumber: form.vatNumber || undefined,
    street: form.addressStreet || undefined,
    city: form.addressCity || undefined,
    postalZone: form.addressPostal || undefined,
  };
}

/**
 * Indique si le shell Indep devrait proposer Paramètres entreprise.
 * @param {{ modules?: Record<string, boolean>, primarySituation?: string, legalStructure?: string|null }|null|undefined} taxState
 */
export function shouldShowCompanySettings(taxState) {
  if (!taxState) return false;
  const m = taxState.modules || {};
  if (m.selfEmployedTax || m.accounting || m.vat) return true;
  if (taxState.primarySituation === "independant") return true;
  if (normalizeLegalStructure(taxState.legalStructure)) return true;
  return false;
}
