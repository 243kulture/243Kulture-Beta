// @ts-check

/**
 * @typedef {"VAT"|"ACCOUNTING"|"IPP"|"EXPENSE"|"INVOICE"|"TAX"|"ADVISOR"} Domain
 * @typedef {"HIGH"|"MEDIUM"|"LOW"} RuleConfidence
 * @typedef {{ doc: string, file: string, section: string, note?: string }} SourceRef
 * @typedef {Object} Rule
 * @property {string} id
 * @property {Domain} domain
 * @property {string} category
 * @property {string} rule                 Client-safe statement of the rule.
 * @property {string[]} conditions
 * @property {string[]} exceptions
 * @property {{ formula: string, params: Record<string, any> }} calculation
 * @property {number|null} taxYear          Exercice d'imposition (null = not year-bound).
 * @property {number|null} incomeYear       Année des revenus.
 * @property {string|null} validFrom
 * @property {string|null} validUntil
 * @property {string[]} taxpayerTypes
 * @property {RuleConfidence} confidence
 * @property {boolean} requiresVerification
 * @property {SourceRef[]} sourceInternal
 * @property {string[]} tests
 * @property {string[]} conflicts          RULE_CONFLICT ids touching this rule.
 */

export const ALL_TAXPAYERS = ["independant", "profession_liberale", "salarie", "dirigeant", "remplacement", "proprietaire", "particulier"];

/**
 * Builds a rule with defaults. Year-bound rules get validity dates from the
 * income year (Belgian IPP: exercice N taxes revenus N-1).
 * @param {Partial<Rule> & { id: string, domain: Domain, category: string, rule: string }} r
 * @returns {Rule}
 */
export function defineRule(r) {
  const taxYear = r.taxYear ?? null;
  const incomeYear = r.incomeYear ?? (taxYear ? taxYear - 1 : null);
  return {
    conditions: [],
    exceptions: [],
    calculation: { formula: "", params: {} },
    taxpayerTypes: ALL_TAXPAYERS,
    confidence: "MEDIUM",
    requiresVerification: false,
    sourceInternal: [],
    tests: [],
    conflicts: [],
    ...r,
    taxYear,
    incomeYear,
    validFrom: r.validFrom ?? (incomeYear ? `${incomeYear}-01-01` : null),
    validUntil: r.validUntil ?? (incomeYear ? `${incomeYear}-12-31` : null),
  };
}
