// @ts-check

/**
 * Modèle d’accueil parcours particulier — résumé, manquants, prochaine action.
 * Pure functions (testables) ; pas de modification des moteurs fiscaux.
 */

import { fiscalResultLabel, fiscalResultState, formatMoney } from "./moneyDisplay.js";

/** @typedef {"required"|"conditional"|"optional"} DocNeed */

/**
 * Visibilité des panneaux selon le profil (masquer CA/Peppol/TVA pro hors indépendant).
 * @param {{ modules?: Record<string, boolean>, primarySituation?: string, revenueFlags?: Record<string, boolean> }} taxState
 */
export function profilePanesVisibility(taxState = {}) {
  const m = taxState.modules || {};
  const showSelfEmployed = !!m.selfEmployedTax;
  const showEmployee = !!m.ippSalarie && !showSelfEmployed;
  const showRemplacement = !!m.ippRemplacement || !!m.socialOnem;
  const showImmo = !!m.ippImmobilier;
  const showMixte = showSelfEmployed && (!!m.ippSalarie || !!m.ippRemplacement || taxState.primarySituation === "mixte");
  return {
    showSelfEmployed,
    showEmployee,
    showRemplacement,
    showImmo,
    showMixte,
    /** CA HTVA, Peppol, TVA pro, charges pro — uniquement si module indépendant */
    showIndepOnly: showSelfEmployed,
    showCaHtva: showSelfEmployed,
    showPeppol: showSelfEmployed,
    showTvaPro: showSelfEmployed,
    showChargesPro: showSelfEmployed,
  };
}

/**
 * @param {{ obligatoire?: boolean, conditional?: boolean, need?: DocNeed }} doc
 * @returns {DocNeed}
 */
export function docNeedLevel(doc) {
  if (doc.need) return doc.need;
  if (doc.conditional) return "conditional";
  if (doc.obligatoire) return "required";
  return "optional";
}

/**
 * @param {DocNeed} need
 */
export function docNeedLabel(need) {
  if (need === "required") return "Obligatoire";
  if (need === "conditional") return "Conditionnel";
  return "Optionnel";
}

/** Statuts documents produit (pas de faux « validé » auto). */
export const DOC_STATUSES = /** @type {const} */ (["à fournir", "ajouté", "à vérifier", "validé"]);

/**
 * Normalise un ancien statut vers le vocabulaire V0.1 parcours.
 * @param {string} statut
 */
export function normalizeDocStatut(statut) {
  if (statut === "envoyé") return "ajouté";
  if (DOC_STATUSES.includes(/** @type {any} */ (statut))) return statut;
  return "à fournir";
}

/**
 * @param {string} statut
 */
export function docStatutLabel(statut) {
  const s = normalizeDocStatut(statut);
  const map = {
    "à fournir": "À fournir",
    ajouté: "Ajouté",
    "à vérifier": "À vérifier",
    validé: "Validé",
  };
  return map[s] || "À fournir";
}

/**
 * Résumé situation lisible.
 * @param {{
 *   taxState: any,
 *   prenom?: string,
 *   nombreBiens?: number,
 *   profilLabel?: string,
 * }} input
 */
export function buildSituationSummary(input) {
  const label = input.profilLabel || input.taxState?.primaryLabel || "Particulier";
  const secondary = (input.taxState?.secondaryLabels || []).filter(Boolean);
  const bits = [label];
  if (secondary.length) bits.push(...secondary.slice(0, 2));
  if ((input.nombreBiens || 0) > 0 && !/propriétaire|immobilier/i.test(label)) {
    bits.push(`${input.nombreBiens} bien${input.nombreBiens > 1 ? "s" : ""} en location`);
  }
  const coverage = input.taxState?.coverage;
  let honesty = "Estimation indicative — pas une déclaration définitive.";
  if (coverage === "A_VENIR") honesty = "Couverture partielle : certaines règles arrivent bientôt.";
  if (coverage === "REAL") honesty = "Moteurs actifs sur ce profil — vérifie toujours avant dépôt.";
  return {
    title: bits.join(" · "),
    greeting: input.prenom ? `Salut ${input.prenom}` : "Salut",
    honesty,
    coverage: coverage || "PARTIAL",
  };
}

/**
 * Infos importantes manquantes (docs + immo + fiscal).
 * @param {{
 *   docs?: { id: string, nom: string, obligatoire?: boolean, conditional?: boolean, statut?: string, aide?: string }[],
 *   immoSummary?: { biensCount: number, loyerAttendu: number|null, missingCount?: number, confidence?: string }|null,
 *   expectImmo?: boolean,
 *   taxConfidence?: string|null,
 *   hasRevenueInput?: boolean,
 * }} input
 */
export function buildMissingHighlights(input) {
  /** @type {{ id: string, title: string, detail?: string, urgent?: boolean }[]} */
  const items = [];
  const docs = input.docs || [];
  for (const d of docs) {
    const statut = normalizeDocStatut(d.statut || "à fournir");
    if (statut !== "à fournir") continue;
    if (!d.obligatoire && !d.conditional) continue;
    items.push({
      id: `doc-${d.id}`,
      title: d.nom,
      detail: d.aide || (d.obligatoire ? "Document obligatoire" : "Document conditionnel"),
      urgent: !!d.obligatoire,
    });
  }
  if (input.expectImmo && (!input.immoSummary || input.immoSummary.biensCount === 0)) {
    items.push({
      id: "immo-empty",
      title: "Aucun bien enregistré",
      detail: "Ajoute ton bien loué pour suivre loyers et précompte",
      urgent: true,
    });
  }
  if (input.immoSummary && (input.immoSummary.missingCount || 0) > 0) {
    items.push({
      id: "immo-missing",
      title: "Infos manquantes sur un bien",
      detail: `${input.immoSummary.missingCount} champ${input.immoSummary.missingCount > 1 ? "s" : ""} à compléter`,
      urgent: false,
    });
  }
  if (!input.hasRevenueInput) {
    const state = fiscalResultState({
      confidenceStatus: input.taxConfidence || "MISSING_INFORMATION",
      amount: null,
      hasInputs: false,
    });
    items.push({
      id: "fiscal-inputs",
      title: fiscalResultLabel(state),
      detail: "Indique tes revenus ou fournis ta fiche fiscale pour une estimation",
      urgent: false,
    });
  }
  return items.slice(0, 5);
}

/**
 * Une seule prochaine action recommandée.
 * @param {{
 *   missing: ReturnType<typeof buildMissingHighlights>,
 *   immoSummary?: { loyerRetard?: number }|null,
 * }} input
 */
export function pickNextAction(input) {
  const retard = input.immoSummary?.loyerRetard;
  if (typeof retard === "number" && retard > 0) {
    return {
      id: "loyer-retard",
      title: "Régulariser les loyers en retard",
      detail: formatMoney(retard).text,
      target: "immo",
      urgent: true,
    };
  }
  const urgent = input.missing.find((m) => m.urgent);
  if (urgent) {
    return {
      id: urgent.id,
      title: urgent.id.startsWith("doc-") ? `Fournir : ${urgent.title}` : urgent.title,
      detail: urgent.detail,
      target: urgent.id.startsWith("immo") ? "immo" : urgent.id === "fiscal-inputs" ? "impots" : "finances",
      urgent: true,
    };
  }
  if (input.missing[0]) {
    const m = input.missing[0];
    return {
      id: m.id,
      title: m.title,
      detail: m.detail,
      target: m.id.startsWith("immo") ? "immo" : m.id === "fiscal-inputs" ? "impots" : "finances",
      urgent: false,
    };
  }
  return {
    id: "ask-ai",
    title: "Demander à l’assistant Jovatax",
    detail: "Questions simples sur ta situation — sans inventer de chiffres",
    target: "ai",
    urgent: false,
  };
}

/**
 * @param {{
 *   taxState: any,
 *   prenom?: string,
 *   profilLabel?: string,
 *   nombreBiens?: number,
 *   docs?: any[],
 *   immoSummary?: any,
 *   expectImmo?: boolean,
 *   hasRevenueInput?: boolean,
 *   taxConfidence?: string|null,
 * }} input
 */
export function buildParticulierHomeModel(input) {
  const situation = buildSituationSummary(input);
  const panes = profilePanesVisibility(input.taxState);
  const missing = buildMissingHighlights({
    docs: input.docs,
    immoSummary: input.immoSummary,
    expectImmo: input.expectImmo,
    taxConfidence: input.taxConfidence,
    hasRevenueInput: input.hasRevenueInput,
  });
  const nextAction = pickNextAction({ missing, immoSummary: input.immoSummary });
  const docs = input.docs || [];
  const required = docs.filter((d) => d.obligatoire);
  const docsReady = required.filter((d) => normalizeDocStatut(d.statut || "à fournir") !== "à fournir").length;
  return {
    situation,
    panes,
    missing,
    nextAction,
    docsReady,
    docsTotal: required.length,
    showImmoShortcut: panes.showImmo || !!input.expectImmo,
  };
}
