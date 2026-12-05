// @ts-check
import { createRun } from "./core/run.js";

/**
 * Versements anticipés IPP (précomptes / acomptes) — structure pour intégration future.
 * Aucun montant n'est inventé tant que le barème et les données déclaratives ne sont pas validés.
 *
 * @typedef {Object} AdvancePaymentsInput
 * @property {number} [taxYear]
 * @property {number} [priorYearTaxableIncome]
 * @property {number} [priorYearTaxDue]
 * @property {number} [withholdingTax]
 * @property {number} [instalmentsPaid]
 * @property {import("./profile.js").TaxProfile} [profile]
 */

/** Champs à collecter avant tout calcul. */
export const ADVANCE_PAYMENT_FIELDS = [
  { field: "tax.priorYearBalance", question: "Quel était le solde d'impôt de ton dernier avertissement-extrait de rôle ?" },
  { field: "tax.withholding", question: "Quels précomptes professionnels as-tu déjà payés cette année ?" },
  { field: "tax.instalmentsPaid", question: "As-tu déjà versé des acomptes à l'État cette année ?" },
];

/**
 * @param {AdvancePaymentsInput} input
 * @param {{ strict?: boolean, profile?: any }} [opts]
 */
export function computeAdvancePayments(input = {}, opts = {}) {
  const run = createRun("TaxEngine.advancePayments", input, { ...opts, profile: input.profile, taxYear: input.taxYear });
  run.rule("TAX_ECHEANCES_TRIMESTRE");
  const missing = [];
  if (input.priorYearTaxDue === undefined) {
    missing.push({ field: "tax.priorYearBalance", question: ADVANCE_PAYMENT_FIELDS[0].question, impact: "Base des versements anticipés." });
  }
  if (input.withholdingTax === undefined) {
    missing.push({ field: "tax.withholding", question: ADVANCE_PAYMENT_FIELDS[1].question, impact: "Réduit le solde à payer." });
  }
  missing.forEach((m) => run.missing(m));
  return run.finish({
    implemented: false,
    schedule: [],
    nextDue: null,
    amountDue: null,
    note: "Les versements anticipés IPP ne sont pas encore calculés dans Jovatax. Cette structure enregistre les données nécessaires pour une future intégration.",
  });
}
