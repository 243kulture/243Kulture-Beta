// @ts-check
import { createRun } from "./core/run.js";
import { round2 } from "./core/math.js";
import { estimateAnnualTax } from "./taxEngine.js";
import { classifyPurchase } from "./engines/accountingEngine.js";
import { computeIPP } from "./engines/ippEngine.js";

/**
 * @typedef {Object} Scenario
 * @property {string} [label]
 * @property {number} revenue                   Annual revenue excl. VAT.
 * @property {number} expenses                  Annual running expenses excl. VAT.
 * @property {string} [taxpayerType]
 * @property {{ description: string, label?: string, amount: number, tauxTva?: number, usagePro?: number, lifeYears?: number }[]} [purchases]  Amounts VAT included.
 * @property {{ pensionSavings?: number, donations?: number }} [reductions]
 * @property {number} [vatRate]                 Sales VAT rate (percentage).
 * @property {any} [profile]
 */

function evaluate(run, s, opts) {
  const purchases = (s.purchases || []).map((p) => run.absorb(classifyPurchase({ ...p, amountIncludesVat: true, hasInvoice: true, usagePro: p.usagePro ?? 1, marginalRate: 0 }, opts)).result);
  const depreciation = round2(purchases.reduce((m, p) => m + p.resultImpact, 0));
  const purchaseCash = round2((s.purchases || []).reduce((m, p) => m + p.amount, 0));
  const inputVat = round2(purchases.reduce((m, p) => m + p.deductibleVat, 0));
  const expenses = round2(s.expenses + depreciation);
  const tax = run.absorb(estimateAnnualTax({ revenue: s.revenue, expenses, taxpayerType: s.taxpayerType, profile: s.profile }, opts)).result;
  let reductionGain = 0;
  if (s.reductions && (s.reductions.pensionSavings || s.reductions.donations)) {
    const base = { taxpayerType: /** @type {any} */ (tax.taxpayerType), professionalIncome: s.revenue, realExpenses: expenses, socialContributions: tax.socialContributions, communalRate: tax.communalRate };
    const a = run.absorb(computeIPP(base, opts)).result.totalTax;
    const b = run.absorb(computeIPP({ ...base, reductions: s.reductions }, opts)).result.totalTax;
    reductionGain = round2(a - b);
  }
  const outputVat = round2(s.revenue * (s.vatRate ?? 21) / 100);
  const incomeTax = round2(tax.incomeTax - reductionGain);
  const reductionCash = (s.reductions?.pensionSavings || 0) + (s.reductions?.donations || 0);
  return {
    label: s.label || "",
    accountingResult: round2(s.revenue - expenses),
    depreciation,
    incomeTax,
    socialContributions: tax.socialContributions,
    vatBalance: round2(outputVat - inputVat),
    cash: round2(s.revenue - s.expenses - purchaseCash + inputVat - incomeTax - tax.socialContributions - reductionCash),
    marginalRate: tax.marginalRate,
  };
}

/**
 * Compares two scenarios through the real engines.
 * @param {Scenario} scenarioA @param {Scenario} scenarioB
 */
export function simulate(scenarioA, scenarioB, opts = {}) {
  const run = createRun("SimulationEngine", { a: scenarioA.label, b: scenarioB.label }, opts);
  const a = evaluate(run, scenarioA, opts);
  const b = evaluate(run, scenarioB, opts);
  const diff = (k) => round2(b[k] - a[k]);
  const differences = { accountingResult: diff("accountingResult"), incomeTax: diff("incomeTax"), socialContributions: diff("socialContributions"), vatBalance: diff("vatBalance"), cash: diff("cash") };
  const res = run.finish({ scenarioA: a, scenarioB: b, differences });
  return {
    scenarioA: a,
    scenarioB: b,
    differences,
    taxImpact: round2(differences.incomeTax + differences.socialContributions),
    vatImpact: differences.vatBalance,
    accountingImpact: differences.accountingResult,
    cashImpact: differences.cash,
    warnings: res.warnings,
    assumptions: [
      "Montants annuels hors TVA.",
      "Achats amortis de façon linéaire, part professionnelle indiquée.",
      "Cotisations sociales estimées au taux forfaitaire.",
      ...(res.missingInformation.map((m) => `À préciser : ${m.question}`)),
    ],
    confidence: res.confidence,
    missingInformation: res.missingInformation,
    traceId: res.traceId,
  };
}

/** "Et si j'achète X ?" helper. */
export function simulatePurchase(base, purchase, opts = {}) {
  return simulate({ ...base, label: "Sans l'achat" }, { ...base, label: `Avec ${purchase.label || purchase.description}`, purchases: [...(base.purchases || []), purchase] }, opts);
}
