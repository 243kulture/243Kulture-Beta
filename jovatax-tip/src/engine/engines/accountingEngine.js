// @ts-check
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";
import { splitGross } from "./vatEngine.js";
import { corporateTax as isocCorporateTax, estimateIsoc } from "./isocEngine.js";
export { estimateIsoc };
import {
  mapCategoryToAccount,
  resolvePlanMapping,
  enrichJournalLine,
  PCMN_SOURCE,
} from "../pcmn/simplifiedCatalog.js";
import { buildVatAccountContext } from "../pcmn/vatContext.js";

/** Keyword map → expense category. Order matters: first match wins. */
export const CATEGORY_KEYWORDS = [
  { category: "prive", durable: false, re: /bateau de plaisance|vacances|mobilhome|voyage privé/i },
  { category: "informatique", durable: true, re: /ordinateur|laptop|portable|macbook|pc\b|écran|ecran|imprimante|tablette|ipad|serveur|dock/i },
  { category: "telephone", durable: true, re: /smartphone|iphone|gsm|téléphone portable/i },
  { category: "mobilier", durable: true, re: /bureau assis|chaise|mobilier|armoire|étagère|etagere|meuble/i },
  { category: "vehicule", durable: true, re: /voiture|véhicule|vehicule|camionnette|scooter|vélo|velo/i },
  { category: "materiel", durable: true, re: /machine|outillage|matériel professionnel|appareil photo|caméra|camera/i },
  { category: "carburant", durable: false, re: /carburant|essence|diesel|totalenergies|shell|q8|esso|recharge/i },
  { category: "restaurant", durable: false, re: /restaurant|resto\b|repas|lunch|dîner|diner|brasserie|pain quotidien|café|horeca/i },
  { category: "deplacement", durable: false, re: /parking|train|sncb|stib|taxi|uber|péage|q-park/i },
  { category: "telecom", durable: false, re: /proximus|orange|telenet|base\b|abonnement|internet|mobile/i },
  { category: "logiciel", durable: false, re: /logiciel|licence|saas|adobe|microsoft|google workspace|abonnement logiciel/i },
  { category: "fournitures", durable: false, re: /fourniture|papier|matériel de bureau|amazon|cartouche|stylo/i },
  { category: "formation", durable: false, re: /formation|cours en ligne|séminaire|seminaire|livre/i },
  { category: "loyer", durable: false, re: /loyer|location bureau|coworking/i },
  { category: "energie", durable: false, re: /électricité|electricite|gaz|engie|luminus|\beau\b/i },
  { category: "assurance", durable: false, re: /assurance|ethias|axa|ag insurance/i },
];

/** @param {string} text */
export function detectCategory(text) {
  const hit = CATEGORY_KEYWORDS.find((c) => c.re.test(text || ""));
  return hit ? { category: hit.category, durable: hit.durable, detected: true } : { category: "autre", durable: false, detected: false };
}

/**
 * Accounting treatment of a purchase (e.g. "ordinateur 1.500 €").
 * @param {{ description: string, amount: number, amountIncludesVat?: boolean, tauxTva?: number, usagePro?: number,
 *   category?: string, lifeYears?: number, hasInvoice?: boolean, marginalRate?: number }} i
 */
export function classifyPurchase(i, opts = {}) {
  const run = createRun("AccountingEngine.classify", i, opts);
  const det = i.category ? { category: i.category, durable: CATEGORY_KEYWORDS.some((c) => c.category === i.category && c.durable), detected: true } : detectCategory(i.description);
  run.rule("EXP_CATEGORIES");
  if (!det.detected) run.missing({ field: "expense.category", question: "À quoi correspond cette dépense exactement ?" });

  const rate = i.tauxTva ?? 21;
  const incl = i.amountIncludesVat ?? true;
  if (i.amountIncludesVat === undefined) run.warn("Montant considéré TVA comprise.");
  const { ht, tva } = incl ? splitGross(i.amount, rate) : { ht: i.amount, tva: round2(i.amount * rate / 100) };
  run.step("Montant HTVA", ht, "VAT_EXTRACTION_TTC");
  run.rule("ACC_HORS_TVA");

  if (det.category === "prive") {
    run.rule("ACC_USAGE_PRIVE_EXCLU");
    return run.finish({ category: det.category, treatment: "prive", account: null, ht, vat: tva, deductibleVat: 0, depreciation: null, resultImpact: 0, taxImpact: 0 });
  }

  let usage = i.usagePro;
  if (usage === undefined) {
    usage = 1;
    run.missing({ field: "expense.usagePro", question: "Quelle part de cet achat est utilisée pour ton activité (100 %, 80 %…) ?", impact: "Seule la part professionnelle est déductible." });
  } else if (usage < 1) {
    run.rule("ACC_USAGE_PRIVE_EXCLU");
  }

  const planRule = run.rule("ACC_PLAN_COMPTABLE");
  const vatCtx = buildVatAccountContext(i);
  const plan = resolvePlanMapping(vatCtx);
  const deductibleVat =
    !vatCtx.vatAccountsActive || i.hasInvoice === false ? 0 : round2(tva * usage);
  if (vatCtx.vatAccountsActive) {
    run.rule("VAT_DEDUCTION_FACTURE");
    if (i.hasInvoice === undefined) {
      run.missing({
        field: "expense.hasInvoice",
        question: "As-tu une facture au nom de ton entreprise ?",
        impact: "Sans facture, la TVA n'est pas récupérable.",
      });
    }
  } else {
    run.warn(vatCtx.honesty);
  }

  let treatment = "charge";
  let depreciation = null;
  let resultImpact = round2(ht * usage);
  if (det.durable) {
    run.rule("ACC_INVESTISSEMENT_VS_CHARGE");
    treatment = "investissement";
    const lives = run.rule("ACC_AMORTISSEMENT_LINEAIRE").typicalLives;
    const years = i.lifeYears ?? lives[det.category] ?? 5;
    if (i.lifeYears === undefined) run.warn(`Durée d'amortissement proposée : ${years} ans (usage courant).`);
    const annual = round2((ht * usage) / years);
    depreciation = { years, annual, schedule: Array.from({ length: years }, (_, k) => ({ year: k + 1, amount: k === years - 1 ? round2(ht * usage - annual * (years - 1)) : annual })) };
    resultImpact = annual;
    run.step("Amortissement annuel", annual, "ACC_AMORTISSEMENT_LINEAIRE");
  }
  const mapped = mapCategoryToAccount(det.category, { treatment });
  const account =
    mapped ||
    (treatment === "investissement"
      ? plan.fixedAsset
      : det.category === "marchandises"
        ? plan.purchase
        : plan.services || planRule.services);
  const marginal = i.marginalRate;
  if (marginal === undefined) run.missing({ field: "tax.marginalRate", question: "Quel est ton revenu annuel estimé ?", impact: "Permet de chiffrer l'économie d'impôt." });
  const taxImpact = round2(resultImpact * (marginal ?? 0));
  run.step("Impact sur le résultat de l'année", -resultImpact);
  run.step("Économie d'impôt estimée cette année", taxImpact);
  const entries = journalEntries({
    kind: "purchase",
    ht,
    vat: deductibleVat,
    nonDeductibleVat: vatCtx.vatAccountsActive ? round2(tva - deductibleVat) : 0,
    account,
    vatRegime: vatCtx.vatRegime,
    vatExempt: vatCtx.vatExempt,
    chargesVat: vatCtx.chargesVat,
    deductsVat: vatCtx.deductsVat,
    hasVatNumber: vatCtx.hasVatNumber,
  }).result;
  return run.finish({
    category: det.category,
    treatment,
    account,
    accountLabel: enrichJournalLine({ account }).accountLabel,
    pcmnSource: PCMN_SOURCE.id,
    vatAccountsActive: vatCtx.vatAccountsActive,
    ht,
    vat: tva,
    deductibleVat,
    usagePro: usage,
    depreciation,
    resultImpact,
    taxImpact,
    status: "DRAFT",
    postingId: null,
    ledgerPersisted: false,
    entries,
  });
}

/**
 * Journal entries for a purchase or a sale (PCMN simplifié, DRAFT).
 * Comptes TVA 411/451 omis si régime exonéré / franchise / TVA inactive.
 * @param {{
 *   kind: "purchase"|"sale",
 *   ht: number,
 *   vat: number,
 *   nonDeductibleVat?: number,
 *   account?: string,
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   chargesVat?: boolean,
 *   deductsVat?: boolean,
 *   hasVatNumber?: boolean,
 * }} op
 */
export function journalEntries(op, opts = {}) {
  const run = createRun("AccountingEngine.entries", op, opts);
  const planRule = run.rule("ACC_PLAN_COMPTABLE");
  const vatCtx = buildVatAccountContext(op);
  const p = { ...planRule, ...resolvePlanMapping(vatCtx) };
  run.rule("INV_MENTIONS_JOURNAL");
  const nd = op.nonDeductibleVat || 0;
  const vatAmt = vatCtx.vatAccountsActive ? round2(op.vat || 0) : 0;
  /** @type {{ account: string, debit: number, credit: number }[]} */
  let lines;
  if (op.kind === "sale") {
    lines = [
      { account: p.customers, debit: round2(op.ht + vatAmt), credit: 0 },
      { account: p.sales, debit: 0, credit: round2(op.ht) },
    ];
    if (vatCtx.vatAccountsActive && vatAmt !== 0 && p.vatPayable) {
      lines.push({ account: p.vatPayable, debit: 0, credit: vatAmt });
    }
  } else {
    lines = [
      { account: op.account || p.services, debit: round2(op.ht + nd), credit: 0 },
    ];
    if (vatCtx.vatAccountsActive && vatAmt !== 0 && p.vatDeductible) {
      lines.push({ account: p.vatDeductible, debit: vatAmt, credit: 0 });
    }
    lines.push({
      account: p.suppliers,
      debit: 0,
      credit: round2(op.ht + vatAmt + nd),
    });
  }
  /** @type {any[]} */
  const enriched = lines.map(enrichJournalLine);
  // Rétrocompat : `.result` reste un tableau de lignes (tests + journals).
  enriched.status = "DRAFT";
  enriched.postingId = null;
  enriched.ledgerPersisted = false;
  enriched.enclosedAutoPostActive = false;
  enriched.vatAccountsActive = vatCtx.vatAccountsActive;
  enriched.pcmnSource = PCMN_SOURCE.id;
  enriched.honesty = vatCtx.honesty;
  return run.finish(enriched);
}

/**
 * Simplified net result (rules 1 to 10), always excluding VAT.
 * @param {{ sales?: number, debitNotesIssued?: number, creditNotesIssued?: number, adminCoefficient?: number,
 *   purchases?: number, debitNotesReceived?: number, creditNotesReceived?: number, stockStart?: number, stockEnd?: number,
 *   expenses?: { amount: number, usagePro?: number, label?: string }[], assets?: { value: number, years: number, usagePro?: number, label?: string }[] }} i
 */
export function computeResult(i, opts = {}) {
  const run = createRun("AccountingEngine.result", i, opts);
  run.rule("ACC_RESULTAT_SIMPLIFIE");
  run.rule("ACC_HORS_TVA");
  const purchases = (i.purchases || 0) + (i.debitNotesReceived || 0) - (i.creditNotesReceived || 0);
  const pra = round2(purchases + (i.stockStart || 0) - (i.stockEnd || 0));
  if (i.stockStart === undefined && i.stockEnd === undefined) run.warn("Stocks non renseignés : stock initial = stock final supposé.");
  let ca;
  if (i.adminCoefficient) {
    run.rule("ACC_COEFFICIENT_ADMINISTRATIF");
    ca = round2(i.adminCoefficient * pra);
  } else {
    ca = round2((i.sales || 0) + (i.debitNotesIssued || 0) - (i.creditNotesIssued || 0));
  }
  if (i.creditNotesIssued || i.debitNotesIssued || i.creditNotesReceived || i.debitNotesReceived) {
    run.rule("ACC_NOTES_CREDIT_DEBIT");
    run.conflict("CONFLICT_NOTE_CREDIT_SENS", "Sens des notes de crédit/débit à confirmer.");
  }
  const rb = round2(ca - pra);
  const fp = round2((i.expenses || []).reduce((s, e) => s + e.amount * (e.usagePro ?? 1), 0));
  if ((i.expenses || []).some((e) => (e.usagePro ?? 1) < 1)) run.rule("ACC_USAGE_PRIVE_EXCLU");
  const amort = round2((i.assets || []).reduce((s, a) => s + (a.value * (a.usagePro ?? 1)) / a.years, 0));
  if ((i.assets || []).length) run.rule("ACC_AMORTISSEMENT_LINEAIRE");
  const rn = round2(rb - fp - amort);
  run.step("Chiffre d'affaires", ca);
  run.step("Prix de revient des achats", pra);
  run.step("Résultat brut", rb);
  run.step("Frais professionnels", fp);
  run.step("Amortissements", amort);
  run.step("Résultat net", rn);
  return run.finish({ turnover: ca, costOfPurchases: pra, grossResult: rb, expenses: fp, depreciation: amort, netResult: rn, isLoss: rn < 0 });
}

/** Worker payslip. @param {{ gross: number, withholdingRate?: number, employerRate?: number }} i */
export function workerPayslip(i, opts = {}) {
  const run = createRun("AccountingEngine.payslip", i, opts);
  const p = run.rule("ACC_SALAIRE_OUVRIER");
  const onssBase = round2(i.gross * p.workerBase);
  const onss = round2(onssBase * p.employeeOnss);
  const taxableBase = round2(i.gross - onss);
  if (i.withholdingRate === undefined) run.missing({ field: "payroll.withholdingRate", question: "Quel taux de précompte professionnel s'applique à ce salaire ?" });
  const pp = round2(taxableBase * (i.withholdingRate ?? 0));
  if (i.employerRate === undefined) {
    run.missing({ field: "payroll.employerRate", question: "Quel taux de cotisation patronale s'applique ?" });
    run.conflict("CONFLICT_ONSS_PATRONAL_TAUX", "Taux de cotisation patronale à confirmer.");
  }
  const employer = i.employerRate === undefined ? null : round2(onssBase * i.employerRate);
  run.step("Base ONSS (108 %)", onssBase);
  run.step("ONSS personnelle", onss);
  run.step("Précompte professionnel", pp);
  return run.finish({ onssBase, employeeOnss: onss, taxableBase, withholding: pp, net: round2(taxableBase - pp), employerOnss: employer, totalCost: employer === null ? null : round2(i.gross + employer) });
}

/** @param {{ netProfit: number, capital: number, existingReserve?: number }} i */
export function legalReserve(i, opts = {}) {
  const run = createRun("AccountingEngine.legalReserve", i, opts);
  const p = run.rule("ACC_RESERVE_LEGALE");
  const room = Math.max(0, i.capital * p.capShare - (i.existingReserve || 0));
  return run.finish({ allocation: round2(Math.min(Math.max(0, i.netProfit) * p.rate, room)) });
}

/** @param {{ turnover: number, legalForm: string, sector?: string }} i */
export function simplifiedBookkeeping(i, opts = {}) {
  const run = createRun("AccountingEngine.smallBusiness", i, opts);
  const p = run.rule("ACC_PETITE_ENTREPRISE");
  run.rule("ACC_OBLIGATIONS");
  const cap = i.sector === "station_service" ? p.fuelStationCap : p.turnoverCap;
  const eligible = p.eligibleForms.includes(i.legalForm) && i.turnover <= cap;
  if (!p.eligibleForms.includes(i.legalForm)) run.warn("Forme juridique : comptabilité complète.");
  run.conflict("CONFLICT_CONSERVATION_DUREE", "Durée de conservation des pièces : 10 ans conseillés.");
  return run.finish({ eligible, cap, journals: run.rule("ACC_OBLIGATIONS").journals, retentionYearsAdvised: 10 });
}

/** Doubtful receivable: write-down on the amount excluding VAT; VAT recoverable once the loss is final. */
export function doubtfulReceivable(i, opts = {}) {
  const run = createRun("AccountingEngine.doubtful", i, opts);
  run.rule("ACC_CREANCE_DOUTEUSE");
  const { ht, tva } = splitGross(i.ttc, i.tauxTva ?? 21);
  const writeDown = round2(ht * (i.expectedLossShare ?? 1));
  return run.finish({ account: "407", writeDown, recoverableVat: i.lost ? tva : 0 });
}

/** Share of an amount belonging to the next financial year. */
export function deferral(i, opts = {}) {
  const run = createRun("AccountingEngine.deferral", i, opts);
  run.rule("ACC_REGULARISATIONS");
  const day = (d) => new Date(`${d}T00:00:00Z`).getTime() / 86400000;
  const total = day(i.end) - day(i.start) + 1;
  const after = Math.max(0, day(i.end) - day(i.closing));
  return run.finish({ deferred: round2((i.amount * after) / total), currentYear: round2(i.amount - (i.amount * after) / total) });
}

/** Corporate tax delegated to IsocEngine (engines intact — no parallel ISOC). */
export function corporateTax(i, opts = {}) {
  return isocCorporateTax(i, opts);
}
