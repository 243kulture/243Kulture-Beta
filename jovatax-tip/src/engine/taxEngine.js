// @ts-check
import { createRun } from "./core/run.js";
import { round2 } from "./core/math.js";
import { computeIPP } from "./engines/ippEngine.js";
import { computeVatReturn, expenseVat, invoiceVat, nextVatDeadline } from "./engines/vatEngine.js";
import { classifyPurchase, detectCategory } from "./engines/accountingEngine.js";
import { toIppContext, getValue, missingFor } from "./profile.js";

const SELF_EMPLOYED = ["independant", "profession_liberale"];

/** Self-employed social contributions estimate. @param {number} netIncome */
export function socialContributions(netIncome, opts = {}) {
  const run = createRun("TaxEngine.social", { netIncome }, opts);
  const p = run.rule("TAX_COTISATIONS_SOCIALES_ESTIMATION");
  run.conflict("CONFLICT_COTISATIONS_SOCIALES_TAUX", "Cotisations sociales estimées : le montant exact dépend de ta caisse sociale.", opts.strict ? "ACCOUNTANT_REQUIRED" : "ESTIMATE");
  const amount = round2(Math.max(0, netIncome) * p.rate);
  run.step("Cotisations sociales estimées", amount);
  return run.finish({ rate: p.rate, amount, quarterly: round2(amount / 4) });
}

/** Tax-deductibility of an expense (distinct from VAT recovery). */
export function expenseDeductibility(exp, opts = {}) {
  const run = createRun("TaxEngine.deductibility", exp, opts);
  run.rule("EXP_CONDITIONS_DEDUCTIBILITE");
  run.rule("EXP_JUSTIFICATIF");
  const p = run.rule("EXP_TAUX_DEDUCTIBILITE");
  const cat = exp.category || detectCategory(`${exp.categorie || ""} ${exp.note || ""} ${exp.marchand || ""}`).category;
  let rate = p.default;
  if (cat === "restaurant") rate = p.restaurant;
  if (cat === "vehicule" || cat === "carburant") {
    rate = exp.deduct ?? p.vehicle;
    run.conflict("CONFLICT_DEDUCTIBILITE_VEHICULE", "Taux de déductibilité des frais de véhicule à confirmer (dépend du véhicule).");
  } else if (exp.deduct !== undefined && exp.deduct !== rate) {
    run.warn(`Taux saisi (${Math.round(exp.deduct * 100)} %) différent du taux habituel (${Math.round(rate * 100)} %).`);
    rate = exp.deduct;
  }
  if (cat === "prive") {
    run.rule("ACC_USAGE_PRIVE_EXCLU");
    rate = 0;
  }
  const usage = exp.usagePro ?? 1;
  return run.finish({ category: cat, rate, usagePro: usage, effectiveRate: round2(rate * usage * 10000) / 10000 });
}

/**
 * Annual tax estimate for a self-employed person or employee.
 * @param {{ revenue?: number, expenses?: number, taxpayerType?: string, socialContributions?: number, profile?: any, taxYear?: number }} i
 */
export function estimateAnnualTax(i, opts = {}) {
  const run = createRun("TaxEngine.annual", i, { ...opts, profile: i.profile });
  const ctx = i.profile ? toIppContext(i.profile) : {};
  const type = i.taxpayerType || ctx.taxpayerType || "independant";
  if (!i.taxpayerType && !ctx.taxpayerType) {
    run.missing({ field: "activity.taxpayerType", question: "Tu es bien indépendant à titre principal ?" });
  }
  const revenue = i.revenue ?? 0;
  const expenses = i.expenses;
  let social = null;
  if (SELF_EMPLOYED.includes(type)) {
    if (i.socialContributions !== undefined) social = { result: { amount: i.socialContributions } };
    else social = run.absorb(socialContributions(revenue - (expenses || 0), opts), { steps: true });
  }
  run.rule("TAX_PROVISION_PRUDENTE");
  const ipp = run.absorb(computeIPP({
    taxYear: i.taxYear,
    taxpayerType: /** @type {any} */ (type),
    professionalIncome: revenue + (ctx.otherProfessional || 0),
    socialContributions: social ? social.result.amount : undefined,
    realExpenses: expenses,
    household: ctx.household,
    communalRate: ctx.communalRate,
    commuteKm: ctx.commuteKm,
    reductions: ctx.reductions,
  }, opts), { steps: true });
  const incomeTax = Math.max(0, ipp.result.balance);
  const socialAmount = social ? social.result.amount : 0;
  const provision = Math.ceil((incomeTax + socialAmount) / 10) * 10;
  run.step("Impôt estimé", incomeTax);
  run.step("Cotisations sociales estimées", socialAmount);
  run.step("Provision conseillée (arrondie)", provision);
  return run.finish({
    taxpayerType: type,
    revenue,
    expenses: expenses ?? null,
    profit: round2(revenue - (expenses || 0)),
    socialContributions: socialAmount,
    incomeTax: round2(incomeTax),
    provision,
    monthly: Math.ceil(provision / 12),
    effectiveRate: revenue > 0 ? round2((incomeTax / revenue) * 10000) / 10000 : 0,
    marginalRate: ipp.result.marginalRate,
    communalRate: ipp.result.communalRate,
    ipp: ipp.result,
  });
}

/** Marginal rate including communal tax and social contributions, for "set aside" amounts. */
export function marginalBurden(annual) {
  const r = annual.result;
  const social = SELF_EMPLOYED.includes(r.taxpayerType) ? 0.205 : 0;
  return round2((social + (1 - social) * r.marginalRate * (1 + r.communalRate)) * 10000) / 10000;
}

/**
 * Full analysis of one expense: deductibility, VAT, accounting treatment, tax saving.
 * "Est-ce que je peux déduire cette facture ?"
 */
export function analyzeExpense(exp, ctx = {}, opts = {}) {
  const run = createRun("TaxEngine.expense", exp, opts);
  const text = `${exp.categorie || ""} ${exp.note || ""} ${exp.marchand || ""} ${exp.description || ""}`;
  const ded = run.absorb(expenseDeductibility({ ...exp, category: exp.category }, opts));
  const vat = run.absorb(expenseVat({ ttc: exp.ttc, tva: exp.tva, tauxTva: exp.tauxTva, usagePro: exp.usagePro, hasInvoice: exp.hasInvoice, categorie: ded.result.category }, opts));
  const acc = run.absorb(classifyPurchase({
    description: text, amount: exp.ttc, amountIncludesVat: true, tauxTva: exp.tauxTva ?? (exp.tva ? Math.round((exp.tva / (exp.ttc - exp.tva)) * 100) : 21),
    usagePro: exp.usagePro ?? 1, category: ded.result.category, hasInvoice: exp.hasInvoice ?? true, marginalRate: ctx.marginalRate,
  }, opts));
  const deductibleAmount = round2(acc.result.resultImpact * ded.result.rate);
  const taxSaving = ctx.marginalRate === undefined ? null : round2(deductibleAmount * ctx.marginalRate);
  let verdict = "oui";
  if (ded.result.rate === 0) verdict = "non";
  else if (ded.result.effectiveRate < 1) verdict = "partiel";
  if (run.tracker.status === "RULE_CONFLICT") verdict = "a_verifier";
  run.step("Montant déductible cette année", deductibleAmount);
  return run.finish({
    verdict,
    category: ded.result.category,
    fiscalRate: ded.result.rate,
    deductibleAmount,
    vatRecoverable: vat.result.deductible,
    treatment: acc.result.treatment,
    depreciation: acc.result.depreciation,
    taxSaving,
    conditions: ["lien avec ton activité", "part professionnelle uniquement", "payée cette année", "justificatif conservé"],
  });
}

/** VAT and amount to set aside for a new invoice (replaces the flat 45 % rule of thumb). */
export function analyzeInvoice(inv, ctx = {}, opts = {}) {
  const run = createRun("TaxEngine.invoice", inv, opts);
  const vat = run.absorb(invoiceVat(inv, opts));
  const burden = ctx.marginalBurden ?? 0.45;
  if (ctx.marginalBurden === undefined) run.raise("ESTIMATE", "Taux marginal inconnu : 45 % par prudence.");
  const setAsideTax = round2(inv.ht * burden);
  run.step("TVA à reverser", vat.result.vat);
  run.step("Impôt et cotisations à prévoir", setAsideTax);
  run.rule("INV_ECHEANCE_DEFAUT");
  return run.finish({ ...vat.result, setAsideVat: vat.result.vat, setAsideTax, setAside: round2(vat.result.vat + setAsideTax), burden });
}

/** In the app, invoices store their VAT rate (percentage) in `tva`. */
const invoiceRate = (f) => f.tauxTva ?? f.tva ?? 21;

/**
 * Dashboard figures for the self-employed app ({ solde, tva, cotis, impots, aToi, facture, encaisse, attente })
 * computed by the engines, plus the structured analysis behind them.
 * @param {{ factures: any[], depenses: any[], cashStart?: number, profile?: any, today?: string }} i
 */
export function computeDashboard(i, opts = {}) {
  const run = createRun("TaxEngine.dashboard", { factures: i.factures.length, depenses: i.depenses.length }, { ...opts, profile: i.profile });
  const today = i.today || new Date().toISOString().slice(0, 10);
  const profile = i.profile || {};

  const vat = run.absorb(computeVatReturn({
    invoices: i.factures.map((f) => ({ ht: f.ht, tauxTva: invoiceRate(f), type: f.type })),
    expenses: i.depenses.map((d) => ({ ttc: d.ttc, tva: d.tva, usagePro: d.usagePro, categorie: `${d.categorie || ""} ${d.note || ""} ${d.marchand || ""}` })),
    annualTurnover: getValue(profile, "vat.annualTurnover") ?? getValue(profile, "income.expectedAnnualRevenue"),
    date: today,
  }, opts));

  const ht = round2(i.factures.reduce((s, f) => s + f.ht, 0));
  const deductions = i.depenses.map((d) => ({ d, ded: run.absorb(expenseDeductibility(d, opts)) }));
  const fraisHt = round2(deductions.reduce((s, { d, ded }) => s + (d.ttc - d.tva) * ded.result.effectiveRate, 0));
  const profitYtd = round2(Math.max(0, ht - fraisHt));

  const month = Number(today.slice(5, 7));
  const expectedRevenue = getValue(profile, "income.expectedAnnualRevenue");
  const expectedExpenses = getValue(profile, "income.expectedAnnualExpenses");
  const annualRevenue = expectedRevenue ?? round2((ht * 12) / Math.max(1, month));
  const annualExpenses = expectedExpenses ?? round2((fraisHt * 12) / Math.max(1, month));
  if (expectedRevenue === undefined) {
    run.missing({ field: "income.expectedAnnualRevenue", question: "Quel chiffre d'affaires HTVA prévois-tu sur l'année ?", impact: "Sans lui, Jovatax extrapole tes factures actuelles." });
    run.step("Chiffre d'affaires annuel extrapolé", annualRevenue);
  }
  const annual = run.absorb(estimateAnnualTax({ revenue: annualRevenue, expenses: annualExpenses, profile, taxpayerType: getValue(profile, "activity.taxpayerType", "independant") }, opts));
  const annualProfit = Math.max(1, annualRevenue - annualExpenses);
  const share = Math.min(1, profitYtd / annualProfit);
  const cotis = round2(annual.result.socialContributions * share);
  const impots = round2(annual.result.incomeTax * share);
  run.step("Part de l'année déjà facturée", round2(share * 100) / 100);

  const ttcOf = (f) => f.ht * (1 + invoiceRate(f) / 100);
  const encaisse = round2(i.factures.filter((f) => f.statut === "payée").reduce((s, f) => s + ttcOf(f), 0));
  const attente = round2(i.factures.filter((f) => f.statut !== "payée").reduce((s, f) => s + ttcOf(f), 0));
  const solde = round2((i.cashStart || 0) + encaisse - i.depenses.reduce((s, d) => s + d.ttc, 0));
  const vatRegimeValue = getValue(profile, "vat.regime");
  const noVatReturn = vatRegimeValue === "franchise" || vatRegimeValue === "exonere";
  if (noVatReturn) run.step("Pas de déclaration TVA périodique", vatRegimeValue);
  const tva = noVatReturn ? 0 : round2(Math.max(0, vat.result.balance));
  const deadline = run.absorb(nextVatDeadline(today, opts)).result;

  return run.finish({
    solde,
    tva,
    cotis,
    impots,
    aToi: round2(Math.max(0, solde - tva - cotis - impots)),
    facture: round2(i.factures.reduce((s, f) => s + ttcOf(f), 0)),
    encaisse,
    attente,
    analysis: {
      vat: noVatReturn ? { ...vat.result, grids: null, regime: vatRegimeValue } : vat.result,
      vatDeadline: deadline,
      profitYtd,
      fraisHt,
      annual: annual.result,
      marginalBurden: marginalBurden(annual),
      openQuestions: missingFor(profile, "tax"),
    },
  });
}
