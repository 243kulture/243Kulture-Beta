// @ts-check
/**
 * PCMN simplifié — corpus moteur (comme les syllabus KB), PAS un livrable client.
 * Source PDF tip (plan_comptable51) → catalogue interne + mappings DRAFT.
 * Pas d’UI navigateur / PDF imprimable côté client. Pas d’auto-post.
 */

export const PCMN_SOURCE = {
  id: "PCMN_BE_SIMPLIFIE_V1",
  title: "Plan comptable minimum normalisé — extrait simplifié",
  sourcePdf: "jovatax-pcmn-source-plan_comptable51.pdf",
  exposure: "engine_only",
  clientFacing: false,
  printable: false,
  scope: ["independant", "compta_simplifiee", "engine_mapping", "cabinet_draft_api"],
  honesty:
    "Catalogue PCMN moteur (interne) pour mappings DRAFT — non exposé au client, non imprimable, non opposable ; validation comptable humaine requise.",
  classes: {
    1: "Fonds propres, provisions, dettes à plus d'un an",
    2: "Frais d'établissement, actifs immobilisés, créances à plus d'un an",
    3: "Stocks et commandes en cours d'exécution",
    4: "Créances et dettes à un an au plus",
    5: "Placements de trésorerie et valeurs disponibles",
    6: "Charges",
    7: "Produits",
  },
};

/**
 * Comptes actifs pour un indépendant en compta simplifiée.
 * `vatRelated: true` → inactifs si métier / régime exonéré ou franchise.
 * @typedef {{
 *   code: string,
 *   label: string,
 *   class: number,
 *   kind: "equity"|"fixed_asset"|"stock"|"receivable"|"payable"|"cash"|"expense"|"income"|"vat"|"payroll"|"other",
 *   simplified: boolean,
 *   vatRelated?: boolean,
 *   journals?: ("sales"|"purchases"|"financial"|"od")[],
 * }} PcmnAccount
 */

/** @type {PcmnAccount[]} */
export const PCMN_ACCOUNTS = [
  // —— Classe 2 immobilisations (investissement) ——
  { code: "20", label: "Frais d'établissement", class: 2, kind: "fixed_asset", simplified: false },
  { code: "21", label: "Immobilisations incorporelles", class: 2, kind: "fixed_asset", simplified: true },
  { code: "23", label: "Installations, machines et outillage", class: 2, kind: "fixed_asset", simplified: true },
  { code: "24", label: "Mobilier et matériel roulant", class: 2, kind: "fixed_asset", simplified: true },
  { code: "240", label: "Mobilier et matériel de bureau", class: 2, kind: "fixed_asset", simplified: true },
  { code: "28", label: "Immobilisations financières", class: 2, kind: "fixed_asset", simplified: false },

  // —— Classe 3 stocks ——
  { code: "30", label: "Approvisionnements — matières premières", class: 3, kind: "stock", simplified: false },
  { code: "34", label: "Marchandises", class: 3, kind: "stock", simplified: true },

  // —— Classe 4 ——
  { code: "400", label: "Clients", class: 4, kind: "receivable", simplified: true, journals: ["sales"] },
  { code: "407", label: "Créances douteuses", class: 4, kind: "receivable", simplified: true },
  { code: "411", label: "TVA à récupérer", class: 4, kind: "vat", simplified: true, vatRelated: true, journals: ["purchases"] },
  { code: "412", label: "Impôts et précomptes à récupérer", class: 4, kind: "receivable", simplified: false },
  { code: "440", label: "Fournisseurs", class: 4, kind: "payable", simplified: true, journals: ["purchases"] },
  { code: "444", label: "Factures à recevoir", class: 4, kind: "payable", simplified: true },
  { code: "451", label: "TVA à payer", class: 4, kind: "vat", simplified: true, vatRelated: true, journals: ["sales"] },
  { code: "454", label: "ONSS", class: 4, kind: "payroll", simplified: true },
  { code: "455", label: "Rémunérations", class: 4, kind: "payroll", simplified: true },

  // —— Classe 5 ——
  { code: "550", label: "Établissements de crédit (banque)", class: 5, kind: "cash", simplified: true, journals: ["financial"] },
  { code: "570", label: "Caisses-espèces", class: 5, kind: "cash", simplified: true, journals: ["financial"] },

  // —— Classe 6 charges ——
  { code: "600", label: "Achats de matières premières", class: 6, kind: "expense", simplified: false, journals: ["purchases"] },
  { code: "604", label: "Achats de marchandises", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "61", label: "Services et biens divers", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "610", label: "Loyers et charges locatives", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "611", label: "Entretien et réparations", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "612", label: "Fournitures", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "613", label: "Communication", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "614", label: "Assurances diverses", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "615", label: "Marketing", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "616", label: "Transports", class: 6, kind: "expense", simplified: true, journals: ["purchases"] },
  { code: "62", label: "Rémunérations, charges sociales et pensions", class: 6, kind: "payroll", simplified: true },
  { code: "630", label: "Dotations aux amortissements et réductions de valeur", class: 6, kind: "expense", simplified: true },
  { code: "640", label: "Autres charges d'exploitation", class: 6, kind: "expense", simplified: true },

  // —— Classe 7 produits ——
  { code: "700", label: "Chiffre d'affaires", class: 7, kind: "income", simplified: true, journals: ["sales"] },
  { code: "708", label: "Remises, ristournes et rabais accordés", class: 7, kind: "income", simplified: true, journals: ["sales"] },
  { code: "74", label: "Autres produits d'exploitation", class: 7, kind: "income", simplified: true },
];

/** Catégorie dépense moteur → compte charge (classe 6) ou immobilisation (classe 2). */
export const CATEGORY_ACCOUNT_MAP = {
  marchandises: { charge: "604", asset: "34" },
  informatique: { charge: "612", asset: "240" },
  telephone: { charge: "613", asset: "240" },
  mobilier: { charge: "612", asset: "240" },
  vehicule: { charge: "616", asset: "24" },
  materiel: { charge: "611", asset: "23" },
  carburant: { charge: "616", asset: null },
  restaurant: { charge: "612", asset: null },
  deplacement: { charge: "616", asset: null },
  telecom: { charge: "613", asset: null },
  logiciel: { charge: "612", asset: "21" },
  fournitures: { charge: "612", asset: null },
  formation: { charge: "61", asset: null },
  loyer: { charge: "610", asset: null },
  energie: { charge: "61", asset: null },
  assurance: { charge: "614", asset: null },
  autre: { charge: "61", asset: null },
  prive: { charge: null, asset: null },
};

/** Mapping historique ACC_PLAN_COMPTABLE (comptes racines). */
export const DEFAULT_PLAN_CODES = {
  purchase: "604",
  services: "61",
  payroll: "62",
  depreciation: "630",
  fixedAsset: "24",
  vatDeductible: "411",
  vatPayable: "451",
  customers: "400",
  suppliers: "440",
  bank: "550",
  sales: "700",
  cash: "570",
};

/**
 * Régimes / métiers où les comptes TVA (411/451) restent optionnels / inactifs.
 * @param {{
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   chargesVat?: boolean,
 *   deductsVat?: boolean,
 *   hasVatNumber?: boolean,
 *   activity?: string|null,
 * }} ctx
 */
export function vatAccountsActive(ctx = {}) {
  if (ctx.vatExempt === true) return false;
  if (ctx.chargesVat === false || ctx.deductsVat === false) return false;
  const regime = String(ctx.vatRegime || "").toLowerCase();
  if (regime === "exonere" || regime === "franchise" || regime === "exempt") return false;
  // Numéro TVA absent seul ne désactive pas (assujetti en cours de complétion) —
  // seulement si le dossier a déjà signalé un métier / régime hors TVA.
  if (ctx.hasVatNumber === false && (regime === "unknown" || ctx.activityExempt === true)) {
    return false;
  }
  return true;
}

/** @param {string} code */
export function findAccount(code) {
  const c = String(code || "");
  return PCMN_ACCOUNTS.find((a) => a.code === c) || null;
}

/** @param {string} code */
export function labelForAccount(code) {
  const hit = findAccount(code);
  if (hit) return hit.label;
  // Préfixe classe (ex. "2x" legacy → immobilisations)
  if (/^2/.test(String(code))) return "Immobilisations (classe 2)";
  if (/^61/.test(String(code))) return "Services et biens divers";
  return `Compte ${code}`;
}

/**
 * @param {string} category
 * @param {{ treatment?: string }} [opts]
 */
export function mapCategoryToAccount(category, opts = {}) {
  const key = category || "autre";
  const map = CATEGORY_ACCOUNT_MAP[key] || CATEGORY_ACCOUNT_MAP.autre;
  if (key === "prive") return null;
  if (opts.treatment === "investissement") return map.asset || DEFAULT_PLAN_CODES.fixedAsset;
  return map.charge || DEFAULT_PLAN_CODES.services;
}

/**
 * Plan de comptes effectif pour un dossier (VAT optionnelle).
 * @param {{
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   chargesVat?: boolean,
 *   deductsVat?: boolean,
 *   hasVatNumber?: boolean,
 * }} [ctx]
 */
export function resolvePlanMapping(ctx = {}) {
  const vatOn = vatAccountsActive(ctx);
  return {
    ...DEFAULT_PLAN_CODES,
    vatDeductible: vatOn ? DEFAULT_PLAN_CODES.vatDeductible : null,
    vatPayable: vatOn ? DEFAULT_PLAN_CODES.vatPayable : null,
    vatAccountsActive: vatOn,
    source: PCMN_SOURCE.id,
    honesty: PCMN_SOURCE.honesty,
  };
}

/**
 * Liste interne des comptes (API moteur / mapping comptable — pas d’UI client).
 * @param {{ vatActive?: boolean, simplifiedOnly?: boolean }} [opts]
 */
export function listCatalogAccounts(opts = {}) {
  const simplifiedOnly = opts.simplifiedOnly !== false;
  const vatActive = opts.vatActive !== false;
  return PCMN_ACCOUNTS.filter((a) => {
    if (simplifiedOnly && !a.simplified) return false;
    if (a.vatRelated && !vatActive) return false;
    return true;
  }).map((a) => ({
    ...a,
    active: !(a.vatRelated && !vatActive),
    status: a.vatRelated && !vatActive ? "INACTIVE" : "ACTIVE",
  }));
}

/**
 * Catégories dépense liées à un compte (charge ou immobilisation).
 * @param {string} code
 */
export function mappingsForAccount(code) {
  const c = String(code || "");
  /** @type {{ category: string, role: "charge"|"asset" }[]} */
  const links = [];
  for (const [category, map] of Object.entries(CATEGORY_ACCOUNT_MAP)) {
    if (map.charge === c) links.push({ category, role: "charge" });
    if (map.asset === c) links.push({ category, role: "asset" });
  }
  for (const [role, planCode] of Object.entries(DEFAULT_PLAN_CODES)) {
    if (planCode === c) links.push({ category: `plan.${role}`, role: "charge" });
  }
  return links;
}

/**
 * Recherche interne par numéro de compte OU libellé (moteur / mapping).
 * @param {{ query?: string, vatActive?: boolean, simplifiedOnly?: boolean, limit?: number }} [opts]
 */
export function searchAccounts(opts = {}) {
  const q = String(opts.query || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const limit = opts.limit ?? 50;
  const pool = listCatalogAccounts({
    vatActive: opts.vatActive,
    simplifiedOnly: opts.simplifiedOnly,
  });
  if (!q) {
    return {
      query: "",
      match: "none",
      clientFacing: false,
      printable: false,
      exposure: "engine_only",
      results: pool.slice(0, limit).map((a) => ({
        ...a,
        mappings: mappingsForAccount(a.code),
        matchOn: null,
      })),
    };
  }
  const results = [];
  for (const a of pool) {
    const code = a.code.toLowerCase();
    const label = a.label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    let matchOn = null;
    if (code.startsWith(q) || code.includes(q)) matchOn = "number";
    else if (label.includes(q)) matchOn = "title";
    if (!matchOn) continue;
    results.push({
      ...a,
      mappings: mappingsForAccount(a.code),
      matchOn,
    });
    if (results.length >= limit) break;
  }
  return {
    query: opts.query || "",
    match: results.length ? "hit" : "empty",
    clientFacing: false,
    printable: false,
    exposure: "engine_only",
    results,
  };
}

/**
 * Enrichit une ligne journal avec libellé PCMN (DRAFT).
 * @param {{ account: string, debit?: number, credit?: number }} line
 */
export function enrichJournalLine(line) {
  const acc = findAccount(line.account);
  return {
    ...line,
    accountLabel: labelForAccount(line.account),
    pcmnClass: acc?.class ?? null,
    vatRelated: !!acc?.vatRelated,
    status: "DRAFT",
  };
}
