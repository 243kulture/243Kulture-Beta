// @ts-check

/**
 * Duplicate detection: invoice number + supplier + date + amount (TTC).
 * Falls back to supplier + date + amount when number missing.
 *
 * @param {{ invoiceNumber?: string|null, marchand?: string|null, date?: string|null, ttc?: number|null }} candidate
 * @param {Array<{ id?: string, invoiceNumber?: string|null, marchand?: string|null, date?: string|null, ttc?: number|null }>} existing
 * @returns {{ isDuplicate: boolean, match: any|null, reason: string|null }}
 */
export function findExpenseDuplicate(candidate, existing = []) {
  const supplier = norm(candidate.marchand);
  const date = (candidate.date || "").slice(0, 10);
  const ttc = Number(candidate.ttc);
  const number = normInv(candidate.invoiceNumber);
  if (!supplier || !date || !(ttc > 0)) {
    return { isDuplicate: false, match: null, reason: null };
  }

  for (const e of existing || []) {
    if (norm(e.marchand) !== supplier) continue;
    if (Math.abs(Number(e.ttc) - ttc) >= 0.01) continue;
    if ((e.date || "").slice(0, 10) !== date) continue;
    const eNum = normInv(e.invoiceNumber);
    if (number && eNum && number === eNum) {
      return {
        isDuplicate: true,
        match: e,
        reason: `Doublon : même n° ${candidate.invoiceNumber}, fournisseur, date et montant (${e.id || "existant"}).`,
      };
    }
    if (!number || !eNum) {
      return {
        isDuplicate: true,
        match: e,
        reason: `Doublon possible : même fournisseur, date et montant (${e.id || "existant"}).`,
      };
    }
  }
  return { isDuplicate: false, match: null, reason: null };
}

/** @param {string|null|undefined} s */
function norm(s) {
  return String(s || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/** @param {string|null|undefined} s */
function normInv(s) {
  return String(s || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}
