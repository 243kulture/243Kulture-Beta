// @ts-check
/**
 * PCMN_ITAA_ENT_2021_V1 — curated engine corpus (entreprises, 61=nature).
 * Codes/labels from ITAA PDF + mapping CSV only — never invent accounts.
 * Reclass A2–A11 stay ACCOUNTANT_REQUIRED / MISSING until human gate.
 * © ITAA 2021 — engine_only · not printable · not client-facing.
 */
import { CHART_ITAA_ENT_2021_V1 } from "./chartVersions.js";

/** Ambiguity IDs that must never auto-map to a concrete ITAA code. */
export const ACCOUNTANT_GATE_IDS = Object.freeze([
  "A2", // tip 613 Communication → 616 vs destination
  "A3", // tip 615 Marketing → 61652
  "A4", // tip 616 Transports → 615
  "A5", // tip 640 label
  "A6", // asset 21 vs 215
  "A7", // asset 24 vs 241
  "A8", // CAT restaurant
  "A9", // CAT logiciel charge
  "A10", // CAT formation
  "A11", // CAT energie
]);

/**
 * @typedef {{
 *   code: string,
 *   label: string,
 *   class: number,
 *   kind: string,
 *   simplified: boolean,
 *   vatRelated?: boolean,
 *   parentCode?: string|null,
 *   journals?: string[],
 * }} ItaaAccount
 */

/**
 * Curated seed: tip-overlap exact/partial + useful ITAA nature roots present in PDF.
 * No invented codes. Subset for indep DRAFT; searchable corpus grows via import only.
 * @type {ItaaAccount[]}
 */
export const ITAA_ACCOUNTS = [
  // Classe 2
  { code: "20", label: "Frais d'établissement", class: 2, kind: "fixed_asset", simplified: true, parentCode: null },
  { code: "21", label: "Immobilisations incorporelles", class: 2, kind: "fixed_asset", simplified: true, parentCode: null },
  { code: "215", label: "Logiciels", class: 2, kind: "fixed_asset", simplified: true, parentCode: "21" },
  { code: "22", label: "Terrains et constructions", class: 2, kind: "fixed_asset", simplified: false, parentCode: null },
  { code: "23", label: "Installations, machines et outillage", class: 2, kind: "fixed_asset", simplified: true, parentCode: null },
  { code: "24", label: "Mobilier et matériel roulant", class: 2, kind: "fixed_asset", simplified: true, parentCode: null },
  { code: "240", label: "Mobilier et matériel de bureau", class: 2, kind: "fixed_asset", simplified: true, parentCode: "24" },
  { code: "241", label: "Matériel roulant", class: 2, kind: "fixed_asset", simplified: true, parentCode: "24" },
  { code: "28", label: "Immobilisations financières", class: 2, kind: "fixed_asset", simplified: false, parentCode: null },

  // Classe 3
  { code: "30", label: "Matières premières", class: 3, kind: "stock", simplified: false, parentCode: null },
  { code: "31", label: "Approvisionnements et fournitures", class: 3, kind: "stock", simplified: false, parentCode: null },
  { code: "34", label: "Marchandises", class: 3, kind: "stock", simplified: true, parentCode: null },

  // Classe 4
  { code: "400", label: "Clients", class: 4, kind: "receivable", simplified: true, journals: ["sales"], parentCode: "40" },
  { code: "407", label: "Créances douteuses", class: 4, kind: "receivable", simplified: true, parentCode: "40" },
  { code: "411", label: "T.V.A. à récupérer", class: 4, kind: "vat", simplified: true, vatRelated: true, journals: ["purchases"], parentCode: "41" },
  { code: "412", label: "Impôts et précomptes à récupérer", class: 4, kind: "receivable", simplified: false, parentCode: "41" },
  { code: "440", label: "Fournisseurs", class: 4, kind: "payable", simplified: true, journals: ["purchases"], parentCode: "44" },
  { code: "444", label: "Factures à recevoir", class: 4, kind: "payable", simplified: true, parentCode: "44" },
  { code: "451", label: "T.V.A. à payer", class: 4, kind: "vat", simplified: true, vatRelated: true, journals: ["sales"], parentCode: "45" },
  { code: "454", label: "Office national de la Sécurité sociale", class: 4, kind: "payroll", simplified: true, parentCode: "45" },
  { code: "455", label: "Rémunérations", class: 4, kind: "payroll", simplified: true, parentCode: "45" },

  // Classe 5
  { code: "550", label: "Établissements de crédit", class: 5, kind: "cash", simplified: true, journals: ["financial"], parentCode: "55" },
  { code: "570", label: "Caisses – espèces", class: 5, kind: "cash", simplified: true, journals: ["financial"], parentCode: "57" },

  // Classe 6 — nature subdivision for 61
  { code: "600", label: "Achats de matières premières", class: 6, kind: "expense", simplified: false, journals: ["purchases"], parentCode: "60" },
  { code: "601", label: "Achats de fournitures", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "60" },
  { code: "604", label: "Achats de marchandises", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "60" },
  { code: "61", label: "Services et biens divers", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: null },
  { code: "610", label: "Loyers et charges locatives", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "61" },
  { code: "611", label: "Charges d'entretien et de réparations", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "61" },
  { code: "612", label: "Fournitures diverses et énergie", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "61" },
  { code: "613", label: "Rétributions de tiers", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "61" },
  { code: "61331", label: "Prestations informatiques", class: 6, kind: "expense", simplified: false, journals: ["purchases"], parentCode: "613" },
  { code: "614", label: "Assurances – autres que pour le personnel", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "61" },
  { code: "615", label: "Transport et frais y afférents sur ventes", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "61" },
  { code: "616", label: "Poste – Communication – Notoriété", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "61" },
  { code: "6162", label: "Téléphonie", class: 6, kind: "expense", simplified: true, journals: ["purchases"], parentCode: "616" },
  { code: "61652", label: "Publicité", class: 6, kind: "expense", simplified: false, journals: ["purchases"], parentCode: "616" },
  { code: "61658", label: "Frais de réception", class: 6, kind: "expense", simplified: false, journals: ["purchases"], parentCode: "616" },
  { code: "62", label: "Rémunérations, charges sociales et pensions", class: 6, kind: "payroll", simplified: true, parentCode: null },
  { code: "630", label: "Dotations aux amortissements et aux RdV sur immobilisations", class: 6, kind: "expense", simplified: true, parentCode: "63" },
  { code: "640", label: "Charges fiscales d'exploitation", class: 6, kind: "expense", simplified: true, parentCode: "64" },
  { code: "64", label: "Autres charges d'exploitation", class: 6, kind: "expense", simplified: false, parentCode: null },

  // Classe 7
  { code: "700", label: "Ventes et prestations", class: 7, kind: "income", simplified: true, journals: ["sales"], parentCode: "70" },
  { code: "708", label: "Remises, ristournes et rabais accordés (-)", class: 7, kind: "income", simplified: true, journals: ["sales"], parentCode: "70" },
  { code: "74", label: "Autres produits d'exploitation", class: 7, kind: "income", simplified: true, parentCode: null },
];

/**
 * Category maps for ITAA nature — exact/partial only auto-applied.
 * Reclass A2–A11 → gate (null charge + gateId), never invent.
 * @type {Record<string, { charge: string|null, asset: string|null, mapKind: string, gateId?: string|null, proposed?: string|null, note?: string }>}
 */
export const ITAA_CATEGORY_ACCOUNT_MAP = {
  marchandises: { charge: "604", asset: "34", mapKind: "exact" },
  informatique: { charge: "612", asset: "240", mapKind: "partial" },
  telephone: {
    charge: null,
    asset: "240",
    mapKind: "reclass",
    gateId: "A2",
    proposed: "616",
    note: "Tip telecom/telephone → ITAA 616 nature — ACCOUNTANT_REQUIRED",
  },
  telecom: {
    charge: null,
    asset: null,
    mapKind: "reclass",
    gateId: "A2",
    proposed: "616",
    note: "Tip telecom → ITAA 616 / 6162 — ACCOUNTANT_REQUIRED",
  },
  mobilier: { charge: "612", asset: "240", mapKind: "partial" },
  vehicule: {
    charge: null,
    asset: null,
    mapKind: "reclass",
    gateId: "A4",
    proposed: "615",
    note: "Tip vehicule charge → ITAA 615; asset 241 gated A7",
  },
  materiel: { charge: "611", asset: "23", mapKind: "partial" },
  carburant: {
    charge: null,
    asset: null,
    mapKind: "reclass",
    gateId: "A4",
    proposed: "615",
    note: "Carburant → 615 or 61650/51 — ACCOUNTANT_REQUIRED",
  },
  restaurant: {
    charge: null,
    asset: null,
    mapKind: "reclass",
    gateId: "A8",
    proposed: "61658",
    note: "Restaurant → réception 61658 vs 612 — ACCOUNTANT_REQUIRED",
  },
  deplacement: {
    charge: null,
    asset: null,
    mapKind: "reclass",
    gateId: "A4",
    proposed: "615",
    note: "Déplacement → 615 / 61650 — ACCOUNTANT_REQUIRED",
  },
  logiciel: {
    charge: null,
    asset: null,
    mapKind: "reclass",
    gateId: "A9",
    proposed: "61331",
    note: "Logiciel charge → 61331; asset 215 gated A6 — ACCOUNTANT_REQUIRED",
  },
  fournitures: { charge: "612", asset: null, mapKind: "partial" },
  formation: {
    charge: null,
    asset: null,
    mapKind: "none",
    gateId: "A10",
    proposed: "61",
    note: "Formation → 61 vs 6236 — ACCOUNTANT_REQUIRED",
  },
  loyer: { charge: "610", asset: null, mapKind: "exact" },
  energie: {
    charge: null,
    asset: null,
    mapKind: "reclass",
    gateId: "A11",
    proposed: "612",
    note: "Énergie → 6125–6128 — ACCOUNTANT_REQUIRED",
  },
  assurance: { charge: "614", asset: null, mapKind: "partial" },
  autre: { charge: "61", asset: null, mapKind: "exact" },
  prive: { charge: null, asset: null, mapKind: "none" },
};

/** SIMPLIFIE → ITAA account maps from CSV (exact|partial auto; reclass gated). */
export const SIMPLIFIE_TO_ITAA_MAPS = Object.freeze([
  { from: "20", to: "20", kind: "exact" },
  { from: "21", to: "21", kind: "exact", gateId: "A6", note: "Detail 215 Logiciels — human gate for asset software" },
  { from: "23", to: "23", kind: "exact" },
  { from: "24", to: "24", kind: "exact", gateId: "A7", note: "Detail 241 véhicule — human gate" },
  { from: "240", to: "240", kind: "exact" },
  { from: "28", to: "28", kind: "exact" },
  { from: "30", to: "30", kind: "partial" },
  { from: "34", to: "34", kind: "exact" },
  { from: "400", to: "400", kind: "exact" },
  { from: "407", to: "407", kind: "exact" },
  { from: "411", to: "411", kind: "partial" },
  { from: "412", to: "412", kind: "exact" },
  { from: "440", to: "440", kind: "exact" },
  { from: "444", to: "444", kind: "exact" },
  { from: "451", to: "451", kind: "partial" },
  { from: "454", to: "454", kind: "partial" },
  { from: "455", to: "455", kind: "exact" },
  { from: "550", to: "550", kind: "partial" },
  { from: "570", to: "570", kind: "partial" },
  { from: "600", to: "600", kind: "exact" },
  { from: "604", to: "604", kind: "exact" },
  { from: "61", to: "61", kind: "exact" },
  { from: "610", to: "610", kind: "exact" },
  { from: "611", to: "611", kind: "partial" },
  { from: "612", to: "612", kind: "partial" },
  { from: "613", to: null, kind: "reclass", gateId: "A2", proposed: "616" },
  { from: "614", to: "614", kind: "partial" },
  { from: "615", to: null, kind: "reclass", gateId: "A3", proposed: "61652" },
  { from: "616", to: null, kind: "reclass", gateId: "A4", proposed: "615" },
  { from: "62", to: "62", kind: "exact" },
  { from: "630", to: "630", kind: "partial" },
  { from: "640", to: null, kind: "reclass", gateId: "A5", proposed: "640" },
  { from: "700", to: "700", kind: "partial" },
  { from: "708", to: "708", kind: "exact" },
  { from: "74", to: "74", kind: "exact" },
]);

export const ITAA_DEFAULT_PLAN_CODES = Object.freeze({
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
});

export const ITAA_SOURCE = CHART_ITAA_ENT_2021_V1;
