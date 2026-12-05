// @ts-check

/**
 * @typedef {Object} ProfileField
 * @property {any} value
 * @property {string|null} date        Date the value refers to (e.g. situation au 1er janvier).
 * @property {"user"|"document"|"onboarding"|"chat"|"deduced"|"demo"|"assistant_memory"} source
 * @property {"CONFIRMED"|"ESTIMATE"} confidence
 * @property {string} updatedAt
 *
 * @typedef {Record<string, ProfileField>} TaxProfile
 */

/** Profile catalogue: what Jovatax can know, and how to ask for it. */
export const PROFILE_FIELDS = {
  "activity.taxpayerType": { label: "Statut", question: "Quel est ton statut principal : salarié, indépendant, profession libérale ou dirigeant ?", purposes: ["ipp", "tax"] },
  "activity.startDate": { label: "Début d'activité", question: "Depuis quand es-tu indépendant ?", purposes: ["tax"] },
  "activity.legalForm": { label: "Forme juridique", question: "Tu travailles en personne physique ou en société ?", purposes: ["accounting"] },
  "income.expectedAnnualRevenue": { label: "Chiffre d'affaires annuel prévu", question: "Quel chiffre d'affaires HTVA prévois-tu cette année ?", purposes: ["tax", "vat"] },
  "income.expectedAnnualExpenses": { label: "Dépenses professionnelles annuelles", question: "À combien estimes-tu tes dépenses professionnelles sur l'année ?", purposes: ["tax"] },
  "income.otherProfessional": { label: "Autre revenu professionnel", question: "As-tu un autre revenu (salaire, allocations) cette année ?", purposes: ["ipp"] },
  "household.status": { label: "Situation familiale", question: "Au 1er janvier, étais-tu isolé, marié, cohabitant légal ou cohabitant de fait ?", purposes: ["ipp"] },
  "household.spouseIncome": { label: "Revenu du partenaire", question: "Quel est le revenu professionnel net de ton/ta partenaire ?", purposes: ["ipp"] },
  "household.children": { label: "Enfants à charge", question: "Combien d'enfants sont à ta charge au 1er janvier ?", purposes: ["ipp"] },
  "household.childrenUnder3": { label: "Enfants de moins de 3 ans", question: "Parmi eux, combien ont moins de 3 ans ?", purposes: ["ipp"] },
  "household.coparenting": { label: "Coparenté", question: "L'hébergement des enfants est-il partagé à égalité avec l'autre parent ?", purposes: ["ipp"] },
  "identity.commune": { label: "Commune", question: "Dans quelle commune habitais-tu au 1er janvier ?", purposes: ["ipp"] },
  "identity.communalRate": { label: "Taux communal", question: "Connais-tu le taux de la taxe communale de ta commune ?", purposes: ["ipp"] },
  "identity.legalName": { label: "Nom / dénomination", question: "Quel est le nom légal sous lequel tu factures ?", purposes: ["accounting"] },
  "identity.enterpriseNumber": { label: "N° BCE", question: "Quel est ton numéro d'entreprise (BCE) ?", purposes: ["accounting"] },
  "identity.vatNumber": { label: "N° TVA", question: "Quel est ton numéro de TVA ?", purposes: ["accounting"] },
  "identity.addressStreet": { label: "Adresse (rue)", question: "Quelle est l'adresse de facturation (rue et numéro) ?", purposes: ["accounting"] },
  "identity.addressPostal": { label: "Code postal", question: "Quel est le code postal de facturation ?", purposes: ["accounting"] },
  "identity.addressCity": { label: "Ville", question: "Quelle est la ville de facturation ?", purposes: ["accounting"] },
  "identity.contactEmail": { label: "E-mail facturation", question: "Quel e-mail de contact figurer sur tes factures ?", purposes: ["accounting"] },
  "identity.contactPhone": { label: "Téléphone facturation", question: "Quel téléphone de contact figurer sur tes factures ?", purposes: ["accounting"] },
  "tax.commuteKm": { label: "Distance domicile-travail", question: "Quelle distance fais-tu entre ton domicile et ton lieu de travail ?", purposes: ["ipp"] },
  "tax.realExpenses": { label: "Frais réels", question: "As-tu des frais professionnels réels à faire valoir ?", purposes: ["ipp"] },
  "tax.pensionSavings": { label: "Épargne-pension", question: "Verses-tu dans une épargne-pension ? Combien par an ?", purposes: ["ipp"] },
  "tax.donations": { label: "Dons", question: "As-tu fait des dons à des associations agréées ?", purposes: ["ipp"] },
  "vat.regime": { label: "Régime TVA", question: "Es-tu assujetti TVA normal, franchisé ou forfaitaire ?", purposes: ["vat"] },
  "vat.annualTurnover": { label: "Chiffre d'affaires HTVA", question: "Quel chiffre d'affaires HTVA prévois-tu sur l'année ?", purposes: ["vat"] },
};

/** @param {Record<string, any>} [values] @param {ProfileField["source"]} [source] @returns {TaxProfile} */
export function createProfile(values = {}, source = "onboarding") {
  /** @type {TaxProfile} */
  let p = {};
  Object.entries(values).forEach(([k, v]) => {
    p = setField(p, k, v, { source });
  });
  return p;
}

/**
 * Immutable update of one profile field.
 * @param {TaxProfile} profile
 * @param {string} path
 * @param {any} value
 * @param {{ source?: ProfileField["source"], confidence?: ProfileField["confidence"], date?: string|null, now?: string }} [meta]
 * @returns {TaxProfile}
 */
export function setField(profile, path, value, meta = {}) {
  const source = meta.source || "user";
  return {
    ...profile,
    [path]: {
      value,
      date: meta.date ?? null,
      source,
      confidence: meta.confidence || (source === "deduced" || source === "demo" ? "ESTIMATE" : "CONFIRMED"),
      updatedAt: meta.now || new Date().toISOString(),
    },
  };
}

/** @param {TaxProfile} profile @param {string} path @param {any} [fallback] */
export const getValue = (profile, path, fallback) => (profile && profile[path] ? profile[path].value : fallback);

/** @param {TaxProfile} profile @param {string} path */
export const has = (profile, path) => !!(profile && profile[path] && profile[path].value !== undefined && profile[path].value !== null);

/**
 * Questions still open for a purpose, most useful first.
 * @param {TaxProfile} profile
 * @param {"ipp"|"tax"|"vat"|"accounting"} purpose
 */
export function missingFor(profile, purpose) {
  return Object.entries(PROFILE_FIELDS)
    .filter(([k, f]) => f.purposes.includes(purpose) && !has(profile, k))
    .filter(([k]) => k !== "household.spouseIncome" || ["marie", "cohabitant_legal"].includes(getValue(profile, "household.status")))
    .filter(([k]) => !k.startsWith("household.children") || k === "household.children" || getValue(profile, "household.children", 0) > 0)
    .filter(([k]) => k !== "household.coparenting" || getValue(profile, "household.children", 0) > 0)
    .map(([field, f]) => ({ field, question: f.question, label: f.label }));
}

/** Share of the fields relevant to a purpose that are known. */
export function completeness(profile, purpose) {
  const relevant = Object.entries(PROFILE_FIELDS).filter(([, f]) => f.purposes.includes(purpose));
  const known = relevant.filter(([k]) => has(profile, k)).length;
  return relevant.length ? known / relevant.length : 1;
}

/** Engine-facing view of the profile (IPP input fragments). @param {TaxProfile} profile */
export function toIppContext(profile) {
  const g = (k) => getValue(profile, k);
  const household = {
    status: g("household.status"),
    spouseIncome: g("household.spouseIncome"),
    children: g("household.children"),
    childrenUnder3: g("household.childrenUnder3"),
    coparenting: g("household.coparenting"),
  };
  return {
    taxpayerType: g("activity.taxpayerType"),
    household: Object.fromEntries(Object.entries(household).filter(([, v]) => v !== undefined)),
    communalRate: g("identity.communalRate"),
    commuteKm: g("tax.commuteKm"),
    reductions: { pensionSavings: g("tax.pensionSavings"), donations: g("tax.donations") },
    otherProfessional: g("income.otherProfessional"),
  };
}

/** Maps onboarding choices of the app to a profile. @param {{ profil?: string, sousProfil?: string, nombreBiens?: number }} o */
export function profileFromOnboarding(o) {
  const typeMap = { independant: "independant", salarie: "salarie", pensionne: "remplacement", chomage: "remplacement", etudiant: "salarie" };
  const values = {};
  if (o.profil === "independant") values["activity.taxpayerType"] = "independant";
  else if (o.profil === "particulier" || o.sousProfil === "particulier") values["activity.taxpayerType"] = "particulier";
  else if (o.sousProfil && typeMap[o.sousProfil]) values["activity.taxpayerType"] = typeMap[o.sousProfil];
  return createProfile(values, "onboarding");
}
