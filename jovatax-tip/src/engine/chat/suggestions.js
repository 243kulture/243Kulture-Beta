// @ts-check

/**
 * Guided questions & scope catalog for Assistant Beta V1.
 * Orchestration / UX only — no fiscal amounts invented here.
 */

/** @typedef {"salarie"|"independant"|"particulier"|"proprietaire"|"mixte"} AssistantProfile */

/** What the beta assistant can answer (honest scope list). */
export const BETA_CAN_ANSWER = [
  "Estimer impôts / cotisations / provision à partir de montants ou de tes factures",
  "Dire si une dépense est déductible (avec facture ou description + montant)",
  "Calculer le solde TVA à partir de tes factures (grilles à reporter sur Intervat)",
  "Calcul TVA simple (HTVA ↔ TVAC) via le moteur — pas une invention",
  "Guider l'enregistrement d'une dépense / facture et proposer un brouillon d'écriture (DRAFT, jamais POSTED)",
  "Expliquer des concepts fiscaux belges de base (TVA, IPP, HTVA/TVAC…)",
  "Rappeler la prochaine échéance de déclaration TVA",
  "Comparer un achat (simulation Premium)",
  "Expliquer les étapes du dernier calcul (« pourquoi ? »)",
  "Net disponible indépendant quand des factures sont présentes",
  "Premium : analyser ton dossier (incohérences, échéances, provisions) via les moteurs",
];

/** Topics explicitly out of scope in beta — never simulate success. */
export const OUT_OF_SCOPE_PATTERNS = [
  {
    id: "intervat_send",
    // "envoie" (avec i) ≠ "envoyer" (avec y) — couvrir les deux conjugaisons.
    re: /(envoy\w*|envoie|envois|d[ée]pos\w*|soumet\w*|transmet\w*|fil(er|e)).{0,60}(intervat|d[ée]claration tva|tva (au|sur) (le )?spf)/i,
    label: "Envoi / dépôt automatique de la déclaration TVA sur Intervat",
  },
  {
    id: "intervat_send_alt",
    re: /(intervat).{0,60}(envoy|envoie|d[ée]pos|soumet|transmet|fil)/i,
    label: "Envoi / dépôt automatique de la déclaration TVA sur Intervat",
  },
  {
    id: "peppol_send",
    re: /(envoy\w*|envoie|transmet\w*|livr\w*|succ[èe]s).{0,40}peppol|peppol.{0,40}(envoy|envoie|transmet|livr|succ[èe]s)/i,
    label: "Envoi Peppol réel / confirmation de livraison réseau",
  },
  {
    id: "banking",
    re: /(connect\w*|lier|synchronis\w*|ouvertur\w*).{0,40}(banque|bancaire|compte courant)|psd2|open banking|(entr[ée]es|sorties).{0,20}bancaires/i,
    label: "Connexion bancaire (PSD2) et flux de paiements réels",
  },
  {
    id: "syndic",
    re: /\bsyndic\b/i,
    label: "Lien propriétaire ↔ syndic (copropriété)",
  },
];

/**
 * Map profile / modules → assistant suggestion bucket.
 * @param {{ primarySituation?: string, modules?: Record<string, boolean>, secondarySituations?: string[], taxpayerType?: string, nombreBiens?: number }} ctx
 * @returns {AssistantProfile}
 */
export function resolveAssistantProfile(ctx = {}) {
  const primary = ctx.primarySituation || "";
  const modules = ctx.modules || {};
  const secondary = ctx.secondarySituations || [];
  const biens = ctx.nombreBiens ?? 0;
  const mixed =
    secondary.length > 0 ||
    modules.selfEmployedTax && (modules.ippSalarie || primary === "salarie" || primary === "chomage_activite_accessoire") ||
    primary === "mixte" ||
    primary === "chomage_activite_accessoire";

  if (mixed) return "mixte";
  if (primary === "immobilier" || biens > 0 || modules.ippImmobilier) return "proprietaire";
  if (primary === "independant" || modules.selfEmployedTax || ctx.taxpayerType === "independant" || ctx.taxpayerType === "profession_liberale") {
    return "independant";
  }
  if (primary === "particulier" || ctx.taxpayerType === "particulier") return "particulier";
  return "salarie";
}

/**
 * @typedef {{ id: string, label: string, prompt: string }} GuidedSuggestion
 */

/** @type {Record<AssistantProfile, GuidedSuggestion[]>} */
export const GUIDED_BY_PROFILE = {
  salarie: [
    { id: "impot_salarie", label: "Combien d'impôt estimé ?", prompt: "Je suis salarié, j'ai gagné 45.000 € cette année. Combien d'impôt estimé ?" },
    { id: "info_manquante", label: "Que me manque-t-il ?", prompt: "Quelles informations manquent pour affiner mon estimation ? Ne invente pas de chiffre." },
    { id: "pourquoi_estimation", label: "Pourquoi estimation ?", prompt: "Pourquoi c'est une estimation ?" },
    { id: "avant_declaration", label: "Avant déclaration", prompt: "Que dois-je vérifier avant ma déclaration ?" },
  ],
  independant: [
    { id: "net_disponible", label: "Net disponible", prompt: "Quel est mon net disponible ?" },
    { id: "analyse_dossier", label: "Analyser mon dossier", prompt: "Analyse mon dossier" },
    { id: "depenses_deductibles", label: "Dépenses déductibles", prompt: "Est-ce que je peux déduire un resto client de 80 € ?" },
    { id: "tva", label: "TVA", prompt: "Où en est ma TVA ?" },
    { id: "info_manquante", label: "Info manquante", prompt: "Quelles informations manquent pour affiner mon estimation ?" },
    { id: "pourquoi_estimation", label: "Pourquoi estimation ?", prompt: "Pourquoi c'est une estimation ?" },
    { id: "avant_declaration", label: "Avant déclaration", prompt: "Que dois-je vérifier avant ma déclaration TVA ?" },
  ],
  particulier: [
    { id: "impot_particulier", label: "Estimation impôts", prompt: "Je suis particulier, j'ai 12.000 € de revenus. Combien d'impôt estimé ?" },
    { id: "info_manquante", label: "Info manquante", prompt: "Quelles informations manquent pour affiner mon estimation ?" },
    { id: "pourquoi_estimation", label: "Pourquoi estimation ?", prompt: "Pourquoi c'est une estimation ?" },
    { id: "avant_declaration", label: "Avant déclaration", prompt: "Que dois-je vérifier avant ma déclaration ?" },
  ],
  proprietaire: [
    { id: "impot_proprio", label: "Impôt & loyers", prompt: "Je suis propriétaire bailleur. Comment estimer mes impôts ?" },
    { id: "info_manquante", label: "Info manquante", prompt: "Quelles informations manquent pour affiner mon estimation ?" },
    { id: "pourquoi_estimation", label: "Pourquoi estimation ?", prompt: "Pourquoi c'est une estimation ?" },
    { id: "avant_declaration", label: "Avant déclaration", prompt: "Que dois-je vérifier avant ma déclaration ?" },
  ],
  mixte: [
    { id: "net_disponible", label: "Net disponible (pro)", prompt: "Quel est mon net disponible ?" },
    { id: "depenses_deductibles", label: "Dépenses déductibles", prompt: "Est-ce que je peux déduire un resto client de 80 € ?" },
    { id: "tva", label: "TVA", prompt: "Où en est ma TVA ?" },
    { id: "info_manquante", label: "Info manquante", prompt: "Quelles informations manquent pour affiner mon estimation ?" },
    { id: "pourquoi_estimation", label: "Pourquoi estimation ?", prompt: "Pourquoi c'est une estimation ?" },
    { id: "avant_declaration", label: "Avant déclaration", prompt: "Que dois-je vérifier avant ma déclaration ?" },
  ],
};

/** @param {AssistantProfile} profile */
export function guidedSuggestions(profile) {
  return GUIDED_BY_PROFILE[profile] || GUIDED_BY_PROFILE.salarie;
}

/**
 * @param {string} text
 * @returns {{ id: string, label: string }|null}
 */
export function detectOutOfScope(text) {
  const t = text || "";
  for (const p of OUT_OF_SCOPE_PATTERNS) {
    if (p.re.test(t)) return { id: p.id, label: p.label };
  }
  return null;
}

/**
 * Map a missing profile/engine field to a UI module deep-link.
 * @param {string} field
 * @returns {{ module: string, label: string }}
 */
export function fieldToModuleAction(field) {
  if (!field) return { module: "impots", label: "Compléter mon profil" };
  if (field.startsWith("vat.") || field.startsWith("invoice.")) return { module: "impots", label: "Ouvrir Impôts / TVA" };
  if (field.startsWith("expense.") || field === "tax.marginalRate") return { module: "depenses", label: "Compléter la dépense" };
  if (field.startsWith("income.") || field.startsWith("activity.") || field.startsWith("household.") || field.startsWith("identity.") || field.startsWith("tax.")) {
    return { module: "impots", label: "Compléter mon profil fiscal" };
  }
  if (field.startsWith("document.") || field.startsWith("payroll.")) return { module: "depenses", label: "Compléter le document" };
  return { module: "impots", label: "Compléter l'information manquante" };
}
