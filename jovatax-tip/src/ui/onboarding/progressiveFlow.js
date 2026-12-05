// @ts-check
/**
 * Onboarding progressif U1 — logique pure (pas d'UI).
 * Mappe les réponses Q1–Q6 vers les champs legacy (profilType, sousProfil, …)
 * pour ne pas casser shells / modules / docs existants.
 */

/** @typedef {"indep"|"regime"|"structure"|"entityIdentity"|"proSituation"|"logement"|"cumuls"|"comptable"|"complete"} ProgressiveStep */

/** Étapes du nouveau parcours (reprise). */
export const PROGRESSIVE_STEPS = [
  "indep",
  "regime",
  "structure",
  "entityIdentity",
  "proSituation",
  "logement",
  "cumuls",
  "comptable",
];

/** Anciennes étapes encore reprises (compat). */
export const LEGACY_ONBOARDING_STEPS = ["profil", "sousProfil", "logement", "revenusAccessoires", "comptable"];

/** @typedef {"principal"|"complementaire"} IndependentRegime */
/** @typedef {"pp"|"societe"|"asbl"} LegalStructure */
/** @typedef {"salarie"|"ouvrier"|"chomeur"|"cpas"|"pensionne"|"particulier"|"asbl_worker"|"autre"} ProSituation */

export const LEGAL_STRUCTURE_TO_FORM = {
  pp: "personne_physique",
  societe: "societe",
  asbl: "asbl",
};

/**
 * Situations pro si non indépendant (Q3).
 * `sousProfil` = clé docs PROFILS_SIMPLIFIES (sauf cpas → particulier).
 */
export const PRO_SITUATION_OPTIONS = [
  { id: "salarie", label: "Employé", body: "Salaire classique (employé).", sousProfil: "ouvrier", primary: "salarie" },
  { id: "ouvrier", label: "Ouvrier", body: "Travail salarié ouvrier.", sousProfil: "ouvrier", primary: "salarie" },
  { id: "chomeur", label: "Demandeur d'emploi", body: "Allocations ONEM / chômage.", sousProfil: "chomeur", primary: "chomage_remplacement" },
  { id: "cpas", label: "CPAS / aide sociale", body: "Revenu d'intégration ou aide sociale.", sousProfil: "particulier", primary: "particulier" },
  { id: "autre", label: "Autre", body: "Pensionné, sans revenu pro, travailleur ASBL…", sousProfil: null, primary: null },
];

export const PRO_SITUATION_AUTRE_OPTIONS = [
  { id: "pensionne", label: "Pensionné", sousProfil: "pensionne", primary: "retraite" },
  { id: "particulier", label: "Sans revenu professionnel", sousProfil: "particulier", primary: "particulier" },
  { id: "asbl_worker", label: "Travailleur ASBL (salarié / bénévole)", sousProfil: "asbl", primary: "salarie" },
];

/**
 * Chips cumuls (Q5) — filtrées selon réponses déjà données.
 * @param {{ isIndependent?: boolean|null, independentRegime?: string|null, nombreBiens?: number, proSituation?: string|null }} answers
 */
export function availableCumulChips(answers = {}) {
  const chips = [];
  // Indépendant déjà déclaré → ne pas redemander « complément indep » sauf si régime principal
  // (un principal peut aussi avoir un salaire).
  if (!answers.isIndependent) {
    chips.push({
      id: "complementPro",
      label: "Activité indépendante accessoire",
      secondary: "independant",
      flag: "complementPro",
    });
  } else if (answers.independentRegime === "principal") {
    chips.push({
      id: "salarie",
      label: "Aussi salarié / ouvrier",
      secondary: "salarie",
      flag: null,
    });
  } else if (answers.independentRegime === "complementaire") {
    // Complémentaire ⇒ souvent un autre statut ; proposer salarié si pas déjà posé
    chips.push({
      id: "salarie",
      label: "Aussi salarié / ouvrier",
      secondary: "salarie",
      flag: null,
    });
  }
  // Logement déjà posé : si biens > 0, immo déjà actif — ne pas reposer « propriétaire »
  if (!(answers.nombreBiens > 0)) {
    chips.push({
      id: "immobilier",
      label: "Revenus immobiliers (hors étape logement)",
      secondary: "immobilier",
      flag: "immobilier",
    });
  }
  chips.push({
    id: "mobilier",
    label: "Revenus mobiliers (dividendes, intérêts)",
    secondary: "mobilier_investissements",
    flag: "mobilier",
  });
  return chips;
}

/**
 * Prochaine étape après une réponse.
 * @param {ProgressiveStep} step
 * @param {Record<string, any>} answers
 * @returns {ProgressiveStep}
 */
export function nextProgressiveStep(step, answers = {}) {
  switch (step) {
    case "indep":
      return answers.isIndependent ? "regime" : "proSituation";
    case "regime":
      return "structure";
    case "structure":
      return answers.legalStructure === "societe" || answers.legalStructure === "asbl"
        ? "entityIdentity"
        : "logement";
    case "entityIdentity":
      return "logement";
    case "proSituation":
      return "logement";
    case "logement":
      return shouldSkipCumuls(answers) ? "comptable" : "cumuls";
    case "cumuls":
      return "comptable";
    case "comptable":
      return "complete";
    default:
      return "indep";
  }
}

/**
 * Étape précédente (retour).
 * @param {ProgressiveStep} step
 * @param {Record<string, any>} answers
 * @returns {ProgressiveStep|null}
 */
export function prevProgressiveStep(step, answers = {}) {
  switch (step) {
    case "regime":
      return "indep";
    case "structure":
      return "regime";
    case "entityIdentity":
      return "structure";
    case "proSituation":
      return "indep";
    case "logement":
      if (answers.isIndependent) {
        if (answers.legalStructure === "societe" || answers.legalStructure === "asbl") return "entityIdentity";
        return "structure";
      }
      return "proSituation";
    case "cumuls":
      return "logement";
    case "comptable":
      return shouldSkipCumuls(answers) ? "logement" : "cumuls";
    default:
      return null;
  }
}

/**
 * Skip Q5 si aucune chip pertinente (ex. particulier locataire 0 biens, rien à cumuler d'utile).
 * On garde cumuls si au moins une chip non redondante existe — toujours proposer mobilier sauf skip strict.
 * Skip uniquement : indépendant PP principal sans biens → mobilier encore utile → ne pas skip.
 * Skip si : particulier + 0 biens + déjà connu (legacy comportement) — pour propriétaire pur avec biens, skip était legacy.
 * Nouveau : skip seulement si aucune chip (théorique) OU propriétaire-only path déjà couvert.
 *
 * Règle produit Étape 1 : skip cumuls si 0 chips après filtre ET pas de besoin complément ;
 * en pratique `availableCumulChips` a toujours mobilier → rarement skip.
 * Aligné legacy : skip si non-indep + 0 biens + proSituation particulier|cpas (rien d'accessoire attendu).
 * @param {Record<string, any>} answers
 */
export function shouldSkipCumuls(answers = {}) {
  if (answers.isIndependent) return false;
  const chips = availableCumulChips(answers);
  // Particulier / CPAS locataire : on propose quand même mobilier + complément (utile) → pas de skip forcé.
  // Skip uniquement si l'appelant force `skipCumuls` (tests) ou 0 chips.
  if (answers.skipCumuls === true) return true;
  return chips.length === 0;
}

/**
 * Dérive profilType / sousProfil / primarySituation / flags pour shells & modules.
 * Ne supprime pas les champs progressifs.
 * @param {Record<string, any>} answers
 */
export function deriveLegacyOnboarding(answers = {}) {
  const flags = { ...answers.revenueFlags };
  /** @type {string[]} */
  let secondary = Array.isArray(answers.secondarySituations)
    ? [...answers.secondarySituations]
    : [];
  const biens = answers.nombreBiens ?? 0;
  if (biens > 0) flags.immobilier = true;

  /** @type {string|null} */
  let profilType = answers.profilType ?? null;
  /** @type {string|null} */
  let sousProfil = answers.sousProfil ?? null;
  /** @type {string|null} */
  let primarySituation = answers.primarySituation ?? null;

  if (answers.isIndependent === true) {
    profilType = "independant";
    // Structure stockée à part — primary reste independant pour ne pas couper TVA/compta (dirigeant modules).
    primarySituation = "independant";
    sousProfil = null;
    if (answers.independentRegime === "complementaire") {
      flags.complementPro = true;
      if (!secondary.includes("salarie") && secondary.includes("independant")) {
        /* noop */
      }
    }
    // Si chip salarié cochée, garder secondary salarie (cumul) ; shell reste independant (U2 affinera).
  } else if (answers.isIndependent === false) {
    const pro = resolveProSituation(answers.proSituation);
    sousProfil = pro.sousProfil;
    primarySituation = pro.primary;
    if (pro.sousProfil === "particulier" && biens > 0) {
      profilType = "proprietaire";
      primarySituation = "immobilier";
    } else if (pro.sousProfil === "particulier") {
      profilType = "particulier";
    } else if (flags.complementPro || secondary.includes("independant")) {
      profilType = "multi";
      if (pro.sousProfil === "chomeur" || pro.sousProfil === "demandeur_emploi") {
        primarySituation = "chomage_activite_accessoire";
      }
    } else {
      profilType = "simplifie";
    }
  }

  if (flags.complementPro && !secondary.includes("independant") && answers.isIndependent !== true) {
    secondary.push("independant");
  }
  if (flags.mobilier && !secondary.includes("mobilier_investissements")) {
    secondary.push("mobilier_investissements");
  }
  if (flags.immobilier && biens > 0 && !secondary.includes("immobilier") && primarySituation !== "immobilier") {
    secondary.push("immobilier");
  }

  secondary = secondary.filter(Boolean).slice(0, 2);

  return {
    ...answers,
    profilType,
    sousProfil,
    primarySituation,
    nombreBiens: biens,
    revenueFlags: flags,
    secondarySituations: secondary,
    independentRegime: answers.independentRegime ?? null,
    legalStructure: answers.legalStructure ?? null,
    entityIdentity: answers.entityIdentity || null,
    isIndependent: answers.isIndependent ?? null,
    proSituation: answers.proSituation ?? null,
    flowVersion: 2,
  };
}

/**
 * @param {string|null|undefined} id
 */
function resolveProSituation(id) {
  const fromMain = PRO_SITUATION_OPTIONS.find((o) => o.id === id);
  if (fromMain && fromMain.sousProfil) {
    return { sousProfil: fromMain.sousProfil, primary: fromMain.primary };
  }
  const fromAutre = PRO_SITUATION_AUTRE_OPTIONS.find((o) => o.id === id);
  if (fromAutre) {
    return { sousProfil: fromAutre.sousProfil, primary: fromAutre.primary };
  }
  return { sousProfil: "ouvrier", primary: "salarie" };
}

/**
 * Applique une sélection de chips cumuls → flags + secondary.
 * @param {string[]} selectedIds
 * @param {Record<string, any>} answers
 */
export function applyCumulSelection(selectedIds, answers = {}) {
  const chips = availableCumulChips(answers);
  const flags = { ...answers.revenueFlags };
  /** @type {string[]} */
  const secondary = [];
  for (const chip of chips) {
    if (!selectedIds.includes(chip.id)) continue;
    if (chip.flag) flags[chip.flag] = true;
    if (chip.secondary && !secondary.includes(chip.secondary)) secondary.push(chip.secondary);
  }
  return { revenueFlags: flags, secondarySituations: secondary.slice(0, 2) };
}

/**
 * Reprise : quelle étape UI afficher.
 * @param {Record<string, any>} ob
 * @returns {string}
 */
export function resumeProgressiveEtape(ob = {}) {
  if (ob.complete && ob.profilType) {
    return ob.profilType === "independant" ? "independant" : "simplifie";
  }
  const step = ob.step;
  if (step && PROGRESSIVE_STEPS.includes(step)) return step;
  // Legacy incomplete
  if (step && LEGACY_ONBOARDING_STEPS.includes(step)) return step;
  if (ob.flowVersion === 2 || ob.isIndependent != null) return "indep";
  // Ancien parcours sans step
  if (ob.profilType && !ob.sousProfil && (ob.profilType === "multi" || ob.profilType === "simplifie")) {
    return "sousProfil";
  }
  if (ob.profilType && ob.nombreBiens == null && ob.step !== "revenusAccessoires") {
    return "logement";
  }
  if (ob.profilType) return "logement";
  return "indep";
}

/**
 * Workspace shell après onboarding complet.
 * @param {Record<string, any>} ob
 */
export function workspaceEtapeFromOnboarding(ob = {}) {
  const derived = deriveLegacyOnboarding(ob);
  return derived.profilType === "independant" ? "independant" : "simplifie";
}
