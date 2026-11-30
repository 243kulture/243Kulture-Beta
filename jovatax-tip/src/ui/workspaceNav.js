// @ts-check

/**
 * Navigation / display adapté au profil (Phase 1 · Étape 2).
 * Filtre les onglets et la copy selon modules + structure juridique.
 * N’efface aucun module ni donnée — display only.
 */

import { profilePanesVisibility } from "./particulierJourney.js";

/** @typedef {"pp"|"societe"|"asbl"|null} LegalStructure */

export const INDEP_NAV_KEYS = /** @type {const} */ ([
  "accueil",
  "factures",
  "depenses",
  "impots",
  "assistant",
  "banque",
  "comptable_espace",
  "portail_pro",
]);

/** Ordre mobile : 4 primaires + le reste dans Plus. */
export const INDEP_MOBILE_PRIMARY_PREF = /** @type {const} */ ([
  "accueil",
  "factures",
  "depenses",
  "assistant",
]);

/**
 * @param {unknown} raw
 * @returns {LegalStructure}
 */
export function normalizeLegalStructure(raw) {
  if (raw === "pp" || raw === "societe" || raw === "asbl") return raw;
  return null;
}

/**
 * Copy structure (PP ≠ société ≠ ASBL entité). Travailleur ASBL = sousProfil, pas ici.
 * @param {LegalStructure} structure
 */
export function structureDisplayCopy(structure) {
  const s = normalizeLegalStructure(structure);
  if (s === "societe") {
    return {
      id: "societe",
      label: "Société",
      shortLabel: "société",
      tagline: "compta de société, sans jargon",
      homeEyebrow: "Trésorerie société",
      homeInsight: "Résultat disponible (indicatif)",
      invoiceVerb: "Facturer",
      invoiceHint: "Émettre une facture société",
      invoiceTab: "Factures",
      expenseTab: "Dépenses",
      fabLabel: "Nouvelle facture",
      scanHint: "Ticket · TVA",
      bannerNote:
        "Parcours société : facturation et charges pro. L’ISOC complet arrive plus tard — les montants restent indicatifs.",
    };
  }
  if (s === "asbl") {
    return {
      id: "asbl",
      label: "ASBL (entité)",
      shortLabel: "ASBL",
      tagline: "compta d’association, sans jargon",
      homeEyebrow: "Trésorerie association",
      homeInsight: "Solde disponible (indicatif)",
      invoiceVerb: "Recette",
      invoiceHint: "Enregistrer une entrée",
      invoiceTab: "Recettes",
      expenseTab: "Charges",
      fabLabel: "Nouvelle recette",
      scanHint: "Justificatif · charges",
      bannerNote:
        "Parcours ASBL (entité) — distinct du travailleur ASBL salarié. Recettes et charges ; pas de fausse SRL.",
    };
  }
  // pp ou legacy (pas de structure) — copy indépendant personne physique
  return {
    id: s === "pp" ? "pp" : "pp_default",
    label: s === "pp" ? "Personne physique" : "Indépendant",
    shortLabel: s === "pp" ? "personne physique" : "indépendant",
    tagline: "ta compta, sans compta",
    homeEyebrow: "Tu peux te payer",
    homeInsight: "Tu peux te payer",
    invoiceVerb: "Facturer",
    invoiceHint: "3 champs, c’est parti",
    invoiceTab: "Factures",
    expenseTab: "Dépenses",
    fabLabel: "Nouvelle facture",
    scanHint: "Ticket · TVA calculée",
    bannerNote: null,
  };
}

/**
 * @param {{ modules?: Record<string, boolean> }} taxState
 */
function hasProOps(taxState) {
  const m = taxState?.modules || {};
  return !!(m.selfEmployedTax || m.accounting || m.vat);
}

/**
 * Visibilité onglets shell Indépendant — modules + portail ; structure = copy seulement.
 * @param {{
 *   taxState?: { modules?: Record<string, boolean>, primarySituation?: string, secondarySituations?: string[], revenueFlags?: Record<string, boolean>, legalStructure?: string|null, independentRegime?: string|null },
 *   legalStructure?: string|null,
 *   independentRegime?: string|null,
 *   comptablePortal?: boolean,
 * }} input
 */
export function resolveIndepNav(input = {}) {
  const taxState = input.taxState || {};
  const structure = normalizeLegalStructure(
    input.legalStructure ?? taxState.legalStructure ?? null
  );
  const regime =
    input.independentRegime ?? taxState.independentRegime ?? null;
  const panes = profilePanesVisibility(taxState);
  const copy = structureDisplayCopy(structure);
  const proOps = hasProOps(taxState);
  // Legacy / comptes déjà configurés en shell independant : garder les ops pro
  // même si modules incomplets (régression = cacher Factures par erreur).
  const showOps = proOps || taxState.primarySituation === "independant";

  /** @type {Record<string, boolean>} */
  const visible = {
    accueil: true,
    factures: showOps,
    depenses: showOps,
    impots: true,
    assistant: true,
    banque: showOps,
    comptable_espace: true,
    portail_pro: !!input.comptablePortal,
  };

  /** @type {Record<string, string>} */
  const labels = {
    accueil: "Accueil",
    factures: copy.invoiceTab,
    depenses: copy.expenseTab,
    impots: "Impôts",
    assistant: "Assistant",
    banque: "Auto",
    comptable_espace: "Comptable",
    portail_pro: "Mes clients",
  };

  const keys = INDEP_NAV_KEYS.filter((k) => visible[k]);

  const secondary = Array.isArray(taxState.secondarySituations)
    ? taxState.secondarySituations.filter(Boolean)
    : [];
  const isCumul =
    secondary.length > 0 ||
    !!taxState.revenueFlags?.complementPro ||
    !!panes.showMixte ||
    regime === "complementaire";

  return {
    shell: "independant",
    structure,
    regime,
    panes,
    copy,
    visible,
    labels,
    keys,
    isCumul,
    showInvoiceFab: showOps,
    showProHomeCtas: showOps,
    tagline:
      regime === "complementaire"
        ? `${copy.tagline} · activité complémentaire`
        : copy.tagline,
    structureLabel: structure ? copy.label : null,
    bannerNote: copy.bannerNote,
  };
}

/**
 * Construit la liste d’onglets filtrée (desktop + base mobile).
 * @param {ReturnType<typeof resolveIndepNav>} nav
 * @param {Array<{ cle: string, Icone: any }>} iconDefs cle → Icone
 */
export function buildIndepNavItems(nav, iconDefs) {
  const byCle = new Map(iconDefs.map((d) => [d.cle, d]));
  return nav.keys.map((cle) => {
    const def = byCle.get(cle);
    return {
      cle,
      label: nav.labels[cle] || cle,
      Icone: def?.Icone,
    };
  });
}

/**
 * Split mobile : jusqu’à 4 primaires selon préférence, reste dans Plus.
 * @param {Array<{ cle: string, label: string, Icone: any }>} items
 * @param {string} activeCle
 */
export function splitIndepMobileNav(items, activeCle) {
  const preferred = INDEP_MOBILE_PRIMARY_PREF.filter((k) =>
    items.some((i) => i.cle === k)
  );
  const primaryKeys = preferred.slice(0, 4);
  // Si moins de 4 préférés visibles, compléter avec d’autres clés (hors portail).
  if (primaryKeys.length < 4) {
    for (const it of items) {
      if (primaryKeys.length >= 4) break;
      if (primaryKeys.includes(it.cle)) continue;
      if (it.cle === "portail_pro") continue;
      primaryKeys.push(it.cle);
    }
  }
  const primary = items.filter((i) => primaryKeys.includes(i.cle));
  const plus = items.filter((i) => !primaryKeys.includes(i.cle));
  return {
    primary,
    plus,
    plusActive: plus.some((o) => o.cle === activeCle),
  };
}

/**
 * Si l’onglet actif n’est plus visible → accueil (pas de page morte).
 * @param {string} current
 * @param {string[]} keys
 */
export function clampNavKey(current, keys) {
  if (keys.includes(current)) return current;
  return keys.includes("accueil") ? "accueil" : keys[0] || "accueil";
}

/**
 * Libellé situation workspace — structure + cumuls.
 * @param {any} taxState
 * @param {number} [nombreBiens]
 * @param {{ legalStructure?: string|null, independentRegime?: string|null }} [opts]
 */
export function workspaceSituationLabel(taxState, nombreBiens = 0, opts = {}) {
  if (!taxState) return "profil";
  const bits = [];
  const structure = normalizeLegalStructure(
    opts.legalStructure ?? taxState.legalStructure ?? null
  );
  const copy = structureDisplayCopy(structure);
  if (structure) bits.push(copy.shortLabel);
  else if (taxState.primaryLabel) bits.push(taxState.primaryLabel);

  const immo = nombreBiens > 0 || taxState.revenueFlags?.immobilier;
  if (immo && !/propriétaire|immobilier/i.test(String(bits[0] || ""))) {
    bits.push("propriétaire");
  }
  const regime = opts.independentRegime ?? taxState.independentRegime;
  if (regime === "complementaire") bits.push("complémentaire");
  else if (
    (taxState.secondarySituations || []).length > 0 ||
    taxState.revenueFlags?.complementPro
  ) {
    bits.push("mixte");
  }
  if (!bits.length) return "profil";
  return bits.slice(0, 3).join(" · ").toLowerCase();
}

/**
 * Sections shell Simplifié — réutilise panes ; n’ajoute pas Factures/TVA en nav.
 * @param {any} taxState
 */
export function resolveSimplifieSections(taxState = {}) {
  const panes = profilePanesVisibility(taxState);
  return {
    shell: "simplifie",
    panes,
    sections: {
      home: true,
      finances: true,
      immo: !!panes.showImmo,
      impots: true,
      ai: true,
    },
    showIndepFiscalPanes: !!panes.showIndepOnly,
  };
}
