// @ts-check
/**
 * Détection overdue à partir des dates disponibles — jamais inventer un paiement reçu.
 */

/**
 * @param {string} today YYYY-MM-DD
 * @param {string | null | undefined} echeance
 */
export function isPastDue(today, echeance) {
  if (!echeance || !/^\d{4}-\d{2}-\d{2}/.test(echeance)) return false;
  return echeance.slice(0, 10) < today.slice(0, 10);
}

/**
 * Statuts considérés comme encore ouverts (pas payés / archivés).
 */
const OPEN_STATUSES = new Set([
  "en attente",
  "envoyée",
  "envoyee",
  "relancée",
  "relancee",
  "relance_bloquee",
  "relance_prete",
  "en retard",
  "draft",
  "ouverte",
]);

/**
 * @param {any} facture
 */
export function isOpenInvoice(facture) {
  if (!facture || facture.archived) return false;
  const st = String(facture.statut || "en attente").toLowerCase();
  if (st === "payée" || st === "payee" || st === "annulée" || st === "annulee") return false;
  return OPEN_STATUSES.has(st) || st === "en retard";
}

/**
 * Applique le statut « en retard » si échéance dépassée et facture ouverte.
 * Ne touche jamais une facture déjà payée. Ne confirme pas de paiement.
 * @param {any[]} factures
 * @param {string} [today]
 * @returns {{ factures: any[], changed: { id: string, from: string, to: string, echeance: string }[], skipped: number }}
 */
export function applyOverdueFromDates(factures, today = new Date().toISOString().slice(0, 10)) {
  const changed = [];
  let skipped = 0;
  const next = (factures || []).map((f) => {
    if (!isOpenInvoice(f)) {
      skipped += 1;
      return f;
    }
    if (!isPastDue(today, f.echeance)) return f;
    const from = f.statut || "en attente";
    if (from === "en retard") return f;
    changed.push({ id: f.id, from, to: "en retard", echeance: f.echeance });
    return { ...f, statut: "en retard", overdueDetectedAt: today, overdueSource: "echeance_date" };
  });
  return { factures: next, changed, skipped };
}

/**
 * Suggestions d'actions sur factures en retard (tracking, pas envoi).
 * @param {any[]} factures
 * @param {string} [today]
 */
export function overdueActionSuggestions(factures, today = new Date().toISOString().slice(0, 10)) {
  return (factures || [])
    .filter((f) => f.statut === "en retard" || (isOpenInvoice(f) && isPastDue(today, f.echeance)))
    .slice(0, 10)
    .map((f) => ({
      id: `overdue_${f.id}`,
      kind: "invoice_overdue",
      invoiceId: f.id,
      client: f.client,
      echeance: f.echeance,
      suggestion: "Préparer une relance (envoi uniquement si provider e-mail autorisé)",
      status: "open",
    }));
}
