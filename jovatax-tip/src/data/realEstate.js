// @ts-check
/**
 * Immobilier utilisateur — aucun seed. Persistance via preferences.realEstate.
 * Labels MISSING_INFORMATION / ESTIMATE pour champs absents ou estimés.
 */

/** @typedef {"MISSING_INFORMATION"|"ESTIMATE"|"CONFIRMED"} FieldConfidence */

/**
 * @typedef {Object} Locataire
 * @property {string} id
 * @property {string} [nom]
 * @property {string} [email]
 * @property {string} [telephone]
 * @property {number|null} [loyerMensuel]
 * @property {"attendu"|"encaisse"|"en_retard"|"vacant"} [statutLoyer]
 * @property {string} [logementId]
 */

/**
 * @typedef {Object} Charge
 * @property {string} id
 * @property {string} categorie
 * @property {number|null} montant
 * @property {string} [label]
 * @property {boolean} [estime]
 */

/**
 * @typedef {Object} CreditHypo
 * @property {number|null} montantRestant
 * @property {number|null} mensualite
 * @property {number|null} taux
 * @property {string|null} echeance
 */

/**
 * @typedef {Object} Bien
 * @property {string} id
 * @property {string} [nom]
 * @property {string} [adresse]
 * @property {"direct"|"agence"|"conciergerie"} [gestion]
 * @property {Locataire[]} [locataires]
 * @property {Charge[]} [charges]
 * @property {CreditHypo|null} [credit]
 * @property {{ montant: number|null, echeance: string|null, statut: string|null }} [precompte]
 * @property {number|null} [loyerAttenduMensuel]
 * @property {number|null} [loyerEncaisseMensuel]
 */

/** @type {string[]} */
export const CHARGE_CATEGORIES = [
  "copropriete",
  "assurance",
  "entretien",
  "travaux",
  "gestion",
  "energie",
  "autre",
];

/** @type {Record<string, string>} */
export const CHARGE_LABELS = {
  copropriete: "Copropriété",
  assurance: "Assurance",
  entretien: "Entretien",
  travaux: "Travaux",
  gestion: "Frais de gestion",
  energie: "Énergie (parties communes)",
  autre: "Autre",
};

/**
 * @param {Partial<Bien>} [patch]
 * @returns {Bien}
 */
export function emptyBien(patch = {}) {
  const id = patch.id || `bien-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    nom: patch.nom || "",
    adresse: patch.adresse || "",
    gestion: patch.gestion || "direct",
    locataires: Array.isArray(patch.locataires) ? patch.locataires : [],
    charges: Array.isArray(patch.charges) ? patch.charges : [],
    credit: patch.credit ?? null,
    precompte: patch.precompte ?? { montant: null, echeance: null, statut: null },
    loyerAttenduMensuel: patch.loyerAttenduMensuel ?? null,
    loyerEncaisseMensuel: patch.loyerEncaisseMensuel ?? null,
  };
}

/**
 * @param {Partial<Locataire>} [patch]
 * @returns {Locataire}
 */
export function emptyLocataire(patch = {}) {
  return {
    id: patch.id || `loc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    nom: patch.nom || "",
    email: patch.email || "",
    telephone: patch.telephone || "",
    loyerMensuel: patch.loyerMensuel ?? null,
    statutLoyer: patch.statutLoyer || "attendu",
    logementId: patch.logementId || "",
  };
}

/**
 * @param {unknown} raw
 * @returns {Bien[]}
 */
export function normalizeBiens(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((b) => b && typeof b === "object" && b.id)
    .map((b) =>
      emptyBien({
        ...b,
        locataires: Array.isArray(b.locataires) ? b.locataires.map((l) => emptyLocataire(l)) : [],
        charges: Array.isArray(b.charges)
          ? b.charges.map((c, i) => ({
              id: c.id || `ch-${i}`,
              categorie: CHARGE_CATEGORIES.includes(c.categorie) ? c.categorie : "autre",
              montant: c.montant == null ? null : Number(c.montant),
              label: c.label || "",
              estime: !!c.estime,
            }))
          : [],
      })
    );
}

/**
 * @param {Bien} bien
 * @returns {{ field: string, status: FieldConfidence, label: string }[]}
 */
export function missingFieldsForBien(bien) {
  /** @type {{ field: string, status: FieldConfidence, label: string }[]} */
  const out = [];
  if (!bien.nom?.trim()) out.push({ field: "nom", status: "MISSING_INFORMATION", label: "Nom du bien" });
  if (!bien.adresse?.trim()) out.push({ field: "adresse", status: "MISSING_INFORMATION", label: "Adresse" });
  const attendu = loyerAttendu(bien);
  if (attendu == null) out.push({ field: "loyer", status: "MISSING_INFORMATION", label: "Loyer attendu" });
  if (!bien.precompte?.montant && bien.precompte?.montant !== 0) {
    out.push({ field: "precompte", status: "MISSING_INFORMATION", label: "Précompte immobilier" });
  }
  if (bien.credit && (bien.credit.mensualite == null || bien.credit.montantRestant == null)) {
    out.push({ field: "credit", status: "ESTIMATE", label: "Crédit incomplet (estimation partielle)" });
  }
  return out;
}

/**
 * @param {Bien} bien
 * @returns {number|null}
 */
export function loyerAttendu(bien) {
  if (bien.loyerAttenduMensuel != null && Number.isFinite(bien.loyerAttenduMensuel)) {
    return Number(bien.loyerAttenduMensuel);
  }
  const fromLoc = (bien.locataires || []).reduce((s, l) => s + (Number(l.loyerMensuel) || 0), 0);
  return fromLoc > 0 ? fromLoc : null;
}

/**
 * @param {Bien} bien
 * @returns {number}
 */
export function loyerEncaisse(bien) {
  if (bien.loyerEncaisseMensuel != null && Number.isFinite(bien.loyerEncaisseMensuel)) {
    return Number(bien.loyerEncaisseMensuel);
  }
  return (bien.locataires || [])
    .filter((l) => l.statutLoyer === "encaisse")
    .reduce((s, l) => s + (Number(l.loyerMensuel) || 0), 0);
}

/**
 * @param {Bien} bien
 * @returns {number}
 */
export function loyersEnRetard(bien) {
  return (bien.locataires || [])
    .filter((l) => l.statutLoyer === "en_retard")
    .reduce((s, l) => s + (Number(l.loyerMensuel) || 0), 0);
}

/**
 * @param {Bien} bien
 * @returns {Record<string, { total: number, estime: boolean }>}
 */
export function chargesByCategory(bien) {
  /** @type {Record<string, { total: number, estime: boolean }>} */
  const map = {};
  for (const c of bien.charges || []) {
    const key = c.categorie || "autre";
    if (!map[key]) map[key] = { total: 0, estime: false };
    if (c.montant != null) map[key].total += Number(c.montant) || 0;
    if (c.estime || c.montant == null) map[key].estime = true;
  }
  return map;
}

/**
 * @param {Bien[]} biens
 */
export function summarizeRealEstate(biens) {
  const list = normalizeBiens(biens);
  let attendu = 0;
  let encaisse = 0;
  let retard = 0;
  let charges = 0;
  let creditMensuel = 0;
  let missing = 0;
  let locataires = 0;
  let estimated = false;

  for (const b of list) {
    const a = loyerAttendu(b);
    if (a == null) {
      missing += 1;
      estimated = true;
    } else {
      attendu += a;
    }
    encaisse += loyerEncaisse(b);
    retard += loyersEnRetard(b);
    locataires += (b.locataires || []).length;
    for (const c of b.charges || []) {
      if (c.montant == null) {
        estimated = true;
      } else {
        charges += Number(c.montant) || 0;
        if (c.estime) estimated = true;
      }
    }
    if (b.credit?.mensualite != null) creditMensuel += Number(b.credit.mensualite) || 0;
    missing += missingFieldsForBien(b).filter((m) => m.status === "MISSING_INFORMATION").length;
  }

  const cashflow = encaisse - charges - creditMensuel;
  const rentabiliteBrute = attendu > 0 ? (attendu * 12 - charges * 12) : null;

  return {
    biensCount: list.length,
    locatairesCount: locataires,
    loyerAttendu: attendu,
    loyerEncaisse: encaisse,
    loyerRetard: retard,
    chargesMensuelles: charges,
    creditMensuel,
    cashflowMensuel: list.length ? cashflow : null,
    rentabiliteAnnuelleIndicative: rentabiliteBrute,
    missingCount: missing,
    confidence: list.length === 0 ? "MISSING_INFORMATION" : estimated || missing > 0 ? "ESTIMATE" : "CONFIRMED",
  };
}

/**
 * Lit les biens depuis preferences workspace.
 * @param {Record<string, any>|null|undefined} preferences
 * @returns {Bien[]}
 */
export function biensFromPreferences(preferences) {
  return normalizeBiens(preferences?.realEstate?.biens);
}
