// @ts-check
import { createRun } from "./core/run.js";
import { round2 } from "./core/math.js";
import { computeIPP } from "./engines/ippEngine.js";
import { detectCategory } from "./engines/accountingEngine.js";
import { missingFor, getValue } from "./profile.js";
import { planAtLeast } from "../billing/planCatalog.js";

/**
 * @typedef {Object} AdvisorItem
 * @property {string} id
 * @property {"advice"|"alert"|"explanation"|"simulation"|"missing"} type
 * @property {string} title
 * @property {string} message
 * @property {string[]} ruleIds
 * @property {"CONFIRMED"|"ESTIMATE"|"MISSING_INFORMATION"|"ACCOUNTANT_REQUIRED"|"RULE_CONFLICT"} status
 * @property {number} [amount]
 * @property {{ kind: string, label: string, payload?: any }} [action]
 */

const eur = (n) => `${round2(n).toLocaleString("fr-BE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;

/** Flat-rate vs real expenses, for employees and company directors. */
export function compareFlatVsReal(i, opts = {}) {
  const run = createRun("AdvisorEngine.flatVsReal", i, opts);
  run.rule("ADV_FRAIS_REELS_VS_FORFAIT");
  const flat = run.absorb(computeIPP({ ...i, realExpenses: undefined }, opts));
  const real = run.absorb(computeIPP({ ...i, realExpenses: i.realExpenses ?? 0 }, opts));
  const saving = round2(flat.result.totalTax - real.result.totalTax);
  return run.finish({
    flat: { expenses: flat.result.professionalExpenses.flat, tax: flat.result.totalTax },
    real: { expenses: i.realExpenses ?? 0, tax: real.result.totalTax },
    best: saving > 0 ? "reels" : "forfait",
    saving: Math.abs(saving),
  });
}

/** Category of expenses rising sharply between two periods. */
export function categorySpikes(current, previous, opts = {}) {
  const run = createRun("AdvisorEngine.spikes", { current: current.length, previous: previous.length }, opts);
  const p = run.rule("ADV_HAUSSE_CATEGORIE");
  const sum = (list) => list.reduce((m, d) => {
    const c = d.category || detectCategory(`${d.categorie || ""} ${d.note || ""} ${d.marchand || ""}`).category;
    m[c] = (m[c] || 0) + d.ttc;
    return m;
  }, /** @type {Record<string, number>} */ ({}));
  const a = sum(current);
  const b = sum(previous);
  const spikes = Object.entries(a)
    .filter(([c, v]) => v >= p.minAmount && (b[c] ? (v - b[c]) / b[c] > p.threshold : previous.length > 0))
    .map(([c, v]) => ({ category: c, current: round2(v), previous: round2(b[c] || 0), change: b[c] ? round2((v - b[c]) / b[c]) : null }));
  return run.finish(spikes);
}

/**
 * Advice, alerts, explanations, simulations and missing info from engine outputs.
 * @param {{ dashboard?: any, profile?: any, factures?: any[], depenses?: any[], previousDepenses?: any[], today?: string, movable?: any[], furnishedRental?: boolean, plan?: string }} i
 */
export function advise(i, opts = {}) {
  const run = createRun("AdvisorEngine", { plan: i.plan }, { ...opts, profile: i.profile });
  /** @type {AdvisorItem[]} */
  const items = [];
  const today = i.today || new Date().toISOString().slice(0, 10);
  const days = (d) => Math.round((new Date(`${d}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000);
  const d = i.dashboard?.result;

  if (d) {
    const dl = d.analysis.vatDeadline;
    const left = days(dl.due);
    if (left >= 0 && left <= 30) {
      items.push({ id: "vat_deadline", type: "alert", title: `Déclaration TVA ${dl.quarter} dans ${left} jours`, message: `Prévois ${eur(d.tva)} pour le ${dl.due.split("-").reverse().join("/")}.`, ruleIds: ["VAT_PERIODICITE", "VAT_SOLDE_DECLARATION"], status: "ESTIMATE", amount: d.tva });
    }
    if (d.aToi < d.tva + d.cotis + d.impots && d.solde > 0) {
      items.push({ id: "cash_tension", type: "alert", title: "Trésorerie serrée", message: "Ce que tu dois mettre de côté dépasse ce qui reste réellement disponible.", ruleIds: ["TAX_PROVISION_PRUDENTE"], status: "ESTIMATE" });
    }
    const annual = d.analysis.annual;
    items.push({
      id: "annual_provision", type: "explanation", title: "Ta provision d'impôts",
      message: `Sur l'année, Jovatax estime ${eur(annual.incomeTax)} d'impôt et ${eur(annual.socialContributions)} de cotisations sociales. Ton taux marginal est de ${Math.round(annual.marginalRate * 100)} %.`,
      ruleIds: ["IPP_BAREME_PROGRESSIF", "TAX_COTISATIONS_SOCIALES_ESTIMATION"], status: "ESTIMATE", amount: annual.provision,
    });
  }

  (i.factures || []).filter((f) => f.statut === "en retard").forEach((f) => {
    items.push({ id: `late_${f.id}`, type: "alert", title: `${f.client} n'a pas payé`, message: `La facture ${f.id} est en retard. Des intérêts de retard peuvent être réclamés, sans TVA.`, ruleIds: ["INV_INTERETS_RETARD"], status: "CONFIRMED", action: { kind: "remind_invoice", label: "Relancer", payload: { id: f.id } } });
  });

  if (i.previousDepenses && i.depenses) {
    const spikes = run.absorb(categorySpikes(i.depenses, i.previousDepenses, opts));
    spikes.result.forEach((s) => items.push({ id: `spike_${s.category}`, type: "alert", title: `Dépenses « ${s.category} » en hausse`, message: `${eur(s.current)} contre ${eur(s.previous)} la période précédente.`, ruleIds: ["ADV_HAUSSE_CATEGORIE"], status: "CONFIRMED" }));
  }

  const type = getValue(i.profile, "activity.taxpayerType");
  const pension = getValue(i.profile, "tax.pensionSavings");
  if (d && pension === undefined && d.analysis.annual.incomeTax > 0) {
    const base = { taxpayerType: type || "independant", professionalIncome: d.analysis.annual.revenue, realExpenses: d.analysis.annual.expenses ?? undefined, socialContributions: d.analysis.annual.socialContributions, communalRate: d.analysis.annual.communalRate };
    const a = run.absorb(computeIPP(base, opts));
    const b = run.absorb(computeIPP({ ...base, reductions: { pensionSavings: 1020 } }, opts));
    const gain = round2(a.result.totalTax - b.result.totalTax);
    if (gain > 0) items.push({ id: "pension_savings", type: "simulation", title: "Épargne-pension", message: `Verser 1.020 € réduirait ton impôt d'environ ${eur(gain)}.`, ruleIds: ["IPP_REDUCTION_EPARGNE_PENSION"], status: "ESTIMATE", amount: gain, action: { kind: "open_simulation", label: "Simuler" } });
  }

  if ((i.movable || []).some((m) => m.kind === "dividend")) {
    run.rule("ADV_DECLARER_MOBILIER_REMBOURSEMENT");
    items.push({ id: "declare_dividends", type: "advice", title: "Déclare tes dividendes", message: "Une partie du précompte retenu sur tes dividendes peut t'être remboursée via la déclaration.", ruleIds: ["ADV_DECLARER_MOBILIER_REMBOURSEMENT", "IPP_EXONERATION_DIVIDENDES"], status: "ESTIMATE" });
  }
  if (i.furnishedRental) {
    run.rule("ADV_BAIL_MEUBLE_VENTILATION");
    items.push({ id: "furnished_lease", type: "advice", title: "Location meublée", message: "Une ventilation mobilier / immeuble écrite dans le bail peut réduire l'impôt sur la partie mobilière.", ruleIds: ["ADV_BAIL_MEUBLE_VENTILATION", "IPP_IMMO_MEUBLE"], status: "ESTIMATE" });
  }
  if (type === "salarie" || type === "remplacement") {
    run.rule("ADV_PROPOSITION_SIMPLIFIEE");
    items.push({ id: "simplified_proposal", type: "advice", title: "Proposition de déclaration simplifiée", message: "Vérifie qu'elle reprend bien : dons, personnes à charge, frais de garde, prêt hypothécaire, rentes alimentaires, handicap, longs déplacements.", ruleIds: ["ADV_PROPOSITION_SIMPLIFIEE"], status: "CONFIRMED" });
  }

  missingFor(i.profile || {}, "tax").slice(0, 3).forEach((m) => items.push({ id: `missing_${m.field}`, type: "missing", title: m.label, message: m.question, ruleIds: [], status: "MISSING_INFORMATION", action: { kind: "answer", label: "Répondre", payload: { field: m.field } } }));

  const premium = planAtLeast(i.plan, "standard_plus");
  const visible = premium ? items : items.filter((x) => x.type !== "simulation").slice(0, 3);
  return run.finish({ items: visible, hiddenForPlan: items.length - visible.length, counts: countBy(items) });
}

function countBy(items) {
  return items.reduce((m, x) => ({ ...m, [x.type]: (m[x.type] || 0) + 1 }), /** @type {Record<string, number>} */ ({}));
}
