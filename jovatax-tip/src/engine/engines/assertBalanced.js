// @ts-check
import { round2 } from "../core/math.js";

/**
 * Vérifie l'équilibre comptable d'un jeu de lignes (centime près).
 * @param {Array<{ account?: string, debit?: number, credit?: number }>} lines
 * @param {{ tolerance?: number }} [opts]
 * @returns {{ ok: boolean, debit: number, credit: number, delta: number, message?: string }}
 */
export function assertBalanced(lines, opts = {}) {
  const tolerance = opts.tolerance ?? 0.01;
  const list = Array.isArray(lines) ? lines : [];
  let debit = 0;
  let credit = 0;
  for (const line of list) {
    debit = round2(debit + Number(line?.debit || 0));
    credit = round2(credit + Number(line?.credit || 0));
  }
  const delta = round2(debit - credit);
  if (Math.abs(delta) > tolerance) {
    return {
      ok: false,
      debit,
      credit,
      delta,
      message: `Écriture déséquilibrée : débit ${debit} ≠ crédit ${credit} (Δ ${delta}).`,
    };
  }
  if (list.length === 0) {
    return { ok: false, debit: 0, credit: 0, delta: 0, message: "Aucune ligne d'écriture." };
  }
  return { ok: true, debit, credit, delta: 0 };
}
