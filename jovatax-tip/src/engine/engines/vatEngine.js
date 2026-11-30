// @ts-check
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";

/**
 * @typedef {"standard"|"intracom"|"intracom_service"|"reverse_charge"|"export"|"exempt"|"special"|"credit_note"|"debit_note"} InvoiceType
 *
 * @typedef {Object} VatInvoice
 * @property {number} ht
 * @property {number} [tauxTva]      Percentage (0, 6, 12, 21). Defaults to the standard rate.
 * @property {InvoiceType} [type]
 * @property {"intracom"|"intracom_service"} [original]  For credit notes on intra-EU operations (grid 48).
 * @property {string|null} [clientVatNumber]
 * @property {string} [clientType]   particulier | franchise | exonere | agricole | etranger_non_identifie | assujetti
 * @property {{ privateHousing?: boolean, buildingAgeYears?: number, finalConsumer?: boolean }} [renovation]
 * @property {string} [date]
 *
 * @typedef {"goods"|"services"|"investment"|"intracom_acquisition"|"intracom_service"|"reverse_charge"|"import_deferred"} ExpenseKind
 *
 * @typedef {Object} VatExpense
 * @property {number} ttc
 * @property {number} [ht]           Base for self-assessed operations (defaults to `ttc`).
 * @property {number} [tva]          VAT amount read on the document.
 * @property {number} [tauxTva]      Percentage, used when `tva` is absent.
 * @property {number} [usagePro]     Professional share (0-1), default 1.
 * @property {boolean} [mixedUse]    Mixed-use movable good without a measured share.
 * @property {number} [prorata]      Deduction prorata of a mixed taxable person (0-1).
 * @property {boolean} [hasInvoice]  Default true.
 * @property {string} [categorie]
 * @property {ExpenseKind} [kind]
 * @property {"car"|"van"} [vehicleType]
 * @property {"resale"|"taxi"|"rental"} [vehicleUse]
 * @property {boolean} [staffOnAssignment]  Meals / lodging of staff performing a job outside the company.
 * @property {boolean} [horeca]
 * @property {number} [unitHt]
 * @property {string} [date]
 * @property {string} [asOf]
 * @property {"credit_note"} [type]
 * @property {ExpenseKind} [original]
 */

const LIMITED = /représentation|representation/i;
const FOOD_LODGING = /restaurant|resto\b|repas|horeca|traiteur|h[oô]tel|logement|nuit[ée]e|boisson|caf[ée]\b|lunch|d[îi]ner|d[ée]jeuner|r[ée]ception/i;
const SPIRITS = /spiritueux|whisky|vodka|\bgin\b|rhum|cognac|alcool fort/i;
const GIFT = /cadeau/i;
const VEHICLE = /voiture|v[ée]hicule|carburant|essence|diesel|leasing auto|entretien auto|lavage auto/i;
const INVESTMENT = /mat[ée]riel|informatique|ordinateur|laptop|mobilier|machine|outillage|[ée]quipement|v[ée]hicule|voiture|camionnette/i;
const SELF_ASSESSED_DUE = { intracom_acquisition: "55", intracom_service: "55", reverse_charge: "56", import_deferred: "57" };
const SELF_ASSESSED_BASE = { intracom_acquisition: "86", intracom_service: "88", reverse_charge: "87", import_deferred: "87" };

/** @param {any} run @param {number} rate */
function checkRate(run, rate) {
  const p = run.rule("VAT_TAUX_BELGES");
  if (!p.rates.includes(rate)) {
    run.raise("ACCOUNTANT_REQUIRED", `Taux de TVA ${rate} % inhabituel en Belgique.`);
    run.warn(`Taux de TVA ${rate} % à vérifier.`);
  }
  return rate;
}

/** VAT included in a gross amount. @param {number} ttc @param {number} rate percentage */
export function splitGross(ttc, rate) {
  const ht = ttc / (1 + rate / 100);
  return { ht: round2(ht), tva: round2(ttc - ht) };
}

/** @param {string} date @param {number} days */
const addDays = (date, days) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** Next working day (weekends only: public holidays are not known to the engine). @param {string} date */
const nextWorkingDay = (date) => {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 6 ? addDays(date, 2) : day === 0 ? addDays(date, 1) : date;
};
const iso = (y, m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/**
 * Taxable base of a sale: price, discounts, cash discount, packaging, charges.
 * @param {{ unitPrice: number, quantity?: number, discountPct?: number, cashDiscountPct?: number, cashDiscountTaken?: boolean,
 *   lostPackaging?: number, depositPackaging?: number, charges?: number, mandatoryTip?: number, lateInterest?: number, disbursements?: number, tauxTva?: number }} s
 */
export function taxableBase(s, opts = {}) {
  const run = createRun("VATEngine.base", s, opts);
  run.rule("VAT_BASE_IMPOSABLE");
  const rate = checkRate(run, s.tauxTva ?? run.rule("VAT_TAUX_BELGES").standard);
  const gross = s.unitPrice * (s.quantity ?? 1);
  const afterDiscount = gross * (1 - (s.discountPct || 0) / 100);
  run.step("Prix après remises", round2(afterDiscount));
  const extras = (s.lostPackaging || 0) + (s.charges || 0) + (s.mandatoryTip || 0);
  const withCash = afterDiscount * (1 - (s.cashDiscountPct || 0) / 100) + extras;
  const withoutCash = afterDiscount + extras;
  let base = withCash;
  /** @type {null|{ withCashDiscount: number, withoutCashDiscount: number }} */
  let variants = null;
  if (s.cashDiscountPct && s.cashDiscountTaken === false) {
    run.rule("VAT_ESCOMPTE_EMBALLAGES");
    variants = { withCashDiscount: round2(withCash), withoutCashDiscount: round2(withoutCash) };
    base = withoutCash;
    run.conflict("CONFLICT_TVA_ESCOMPTE", "Escompte non utilisé : traitement de la base TVA à confirmer.");
  }
  const excluded = { lateInterest: s.lateInterest || 0, disbursements: s.disbursements || 0, depositPackaging: s.depositPackaging || 0 };
  run.step("Base imposable", round2(base));
  return run.finish({ base: round2(base), rate, vat: round2(base * rate / 100), excluded, variants });
}

/** Output VAT for one sales invoice, with its return grids. @param {VatInvoice} inv */
export function invoiceVat(inv, opts = {}) {
  const run = createRun("VATEngine.invoice", inv, opts);
  const std = run.rule("VAT_TAUX_BELGES").standard;
  let rate = checkRate(run, inv.tauxTva ?? std);
  run.rule("VAT_COLLECTEE_VENTES");
  const type = inv.type || "standard";

  if (inv.renovation && rate === 6) {
    const p = run.rule("VAT_TAUX_REDUIT_RENOVATION");
    const r = inv.renovation;
    if (r.privateHousing === undefined || r.buildingAgeYears === undefined || r.finalConsumer === undefined) {
      run.missing({ field: "invoice.renovation", question: "Le logement est-il privé, occupé depuis combien d'années, et facturé au consommateur final ?", impact: "Conditions du taux de 6 %." });
    } else if (!r.privateHousing || r.buildingAgeYears < p.minBuildingAgeYears || !r.finalConsumer) {
      rate = std;
      run.warn("Conditions du taux réduit de 6 % non remplies : 21 % appliqué.");
    }
  }

  let due = inv.ht * rate / 100;
  const g = run.rule("VAT_GRILLES_SORTIE");
  /** @type {{ base: string, vat: string|null }} */
  let grid = g.rateGrid[rate] ? { base: g.rateGrid[rate], vat: "54" } : { base: g.special, vat: null };

  if (type === "intracom" || type === "export" || type === "exempt") {
    run.rule("VAT_INTRACOM_EXPORT");
    due = 0;
    if (type === "intracom") {
      run.rule("VAT_LIVRAISON_INTRACOM");
      grid = { base: g.intracomSupply, vat: null };
      if (!inv.clientVatNumber) run.warn("Livraison intracommunautaire : le numéro de TVA européen du client est requis pour l'exemption.");
    } else {
      grid = { base: g.exempt, vat: null };
    }
    run.warn("Opération hors TVA belge : à reprendre au listing / à la déclaration comme opération particulière.");
  }
  if (type === "intracom_service") {
    run.rule("VAT_LIEU_SERVICES");
    due = 0;
    grid = { base: g.intracomService, vat: null };
    if (!inv.clientVatNumber) run.warn("Service à un client européen : son numéro de TVA est requis.");
  }
  if (type === "special") {
    due = 0;
    grid = { base: g.special, vat: null };
  }
  if (type === "reverse_charge") {
    const p = run.rule("VAT_COCONTRACTANT");
    if (inv.clientType && p.excludedClients.includes(inv.clientType)) {
      run.raise("ACCOUNTANT_REQUIRED", "L'autoliquidation ne s'applique pas à ce type de client.");
      run.warn("Autoliquidation impossible pour ce client : TVA facturée normalement.");
    } else {
      due = 0;
      grid = { base: g.reverseCharge, vat: null };
      run.warn("Mention obligatoire sur la facture : « Autoliquidation ».");
    }
  }
  if (type === "credit_note" || type === "debit_note") {
    run.rule("VAT_NOTES_CREDIT");
    run.conflict("CONFLICT_NOTE_CREDIT_SENS", "Sens des notes de crédit/débit à confirmer.");
    if (type === "credit_note") {
      const intracom = inv.original === "intracom" || inv.original === "intracom_service";
      due = intracom ? 0 : -due;
      grid = { base: intracom ? g.creditIntracom : g.creditOther, vat: intracom ? null : "64" };
    }
  }
  run.step("TVA due", round2(due));
  return run.finish({ ht: inv.ht, rate, vat: round2(due), ttc: round2(inv.ht + Math.abs(due)), grid });
}

/** Deductible input VAT for one expense, with its return grids. @param {VatExpense} exp */
export function expenseVat(exp, opts = {}) {
  const run = createRun("VATEngine.expense", exp, opts);
  const hasInvoice = exp.hasInvoice !== false;
  const text = exp.categorie || "";
  const selfAssessed = exp.kind && SELF_ASSESSED_DUE[exp.kind] ? exp.kind : null;
  let vat = exp.tva;
  let ht;
  if (selfAssessed) {
    run.rule(selfAssessed === "reverse_charge" ? "VAT_COCONTRACTANT" : selfAssessed === "import_deferred" ? "VAT_IMPORTATION" : "VAT_ACQUISITION_INTRACOM");
    const rate = checkRate(run, exp.tauxTva ?? run.rule("VAT_TAUX_BELGES").standard);
    ht = exp.ht ?? exp.ttc;
    vat = round2(ht * rate / 100);
    run.step("TVA due par toi (autoliquidation)", vat);
  } else if (vat === undefined || vat === null) {
    run.rule("VAT_EXTRACTION_TTC");
    const rate = checkRate(run, exp.tauxTva ?? run.rule("VAT_TAUX_BELGES").standard);
    vat = splitGross(exp.ttc, rate).tva;
    ht = exp.ttc - vat;
  } else {
    ht = exp.ttc - vat;
    if (exp.ttc > 0) {
      const implied = (vat / (exp.ttc - vat)) * 100;
      const p = run.rule("VAT_TAUX_BELGES");
      if (!p.rates.some((r) => Math.abs(r - implied) < 0.6)) run.warn(`La TVA lue (${round2(vat)} €) ne correspond à aucun taux belge.`);
    }
  }
  run.rule("VAT_DEDUCTION_FACTURE");

  const isVehicle = VEHICLE.test(text) || exp.vehicleType !== undefined;
  let usage = exp.usagePro ?? 1;
  if (exp.usagePro !== undefined && exp.usagePro < 1) run.rule("VAT_DEDUCTION_USAGE_PRO");
  if (exp.usagePro === undefined && exp.mixedUse && !isVehicle) {
    usage = run.rule("VAT_USAGE_MIXTE_FORFAIT").flatShare;
    run.step("Usage professionnel forfaitaire", usage);
  }
  let share = usage;
  if (!hasInvoice) {
    share = 0;
    run.warn("Sans facture, la TVA n'est pas récupérable.");
  }

  const unitHt = exp.unitHt ?? ht;
  if (FOOD_LODGING.test(text) && !exp.staffOnAssignment) {
    run.rule("VAT_DEDUCTION_EXCLUSIONS");
    share = 0;
    run.warn("La TVA sur les repas, boissons, logements et réceptions n'est pas récupérable.");
  } else if (SPIRITS.test(text) && !exp.horeca) {
    run.rule("VAT_DEDUCTION_EXCLUSIONS");
    share = 0;
    run.warn("La TVA sur les boissons spiritueuses n'est pas récupérable.");
  } else if (GIFT.test(text)) {
    const p = run.rule("VAT_DEDUCTION_EXCLUSIONS");
    if (unitHt >= p.giftThresholdHt) {
      share = 0;
      run.warn(`Cadeau d'au moins ${p.giftThresholdHt} € HTVA : TVA non récupérable.`);
    }
  } else if (isVehicle && exp.vehicleType !== "van" && !exp.vehicleUse) {
    const p = run.rule("VAT_VEHICULE_50");
    share = Math.min(share, p.cap);
    if (exp.vehicleType === undefined) {
      run.raise("ESTIMATE", "Type de véhicule inconnu : plafond de 50 % des voitures appliqué.");
      run.warn("Si c'est une camionnette, la TVA est récupérable selon l'usage professionnel.");
    }
  } else if (isVehicle) {
    run.rule("VAT_VEHICULE_50");
  } else if (LIMITED.test(text)) {
    run.rule("VAT_LIMITATIONS_SPECIFIQUES");
    run.warn("Cette catégorie peut avoir une limitation propre de déduction de TVA.");
  }
  const prorata = exp.prorata !== undefined && exp.prorata < 1 ? exp.prorata : 1;
  if (prorata < 1) {
    share *= prorata;
    run.step("Prorata de déduction", prorata);
    run.conflict("CONFLICT_TVA_GRILLE_PRORATA", "Montant à reprendre en grille 81-83 pour un assujetti mixte à confirmer.");
  }

  /** @type {string|null} */
  let deductibleUntil = null;
  if (exp.date) {
    const p = run.rule("VAT_DELAI_DEDUCTION");
    deductibleUntil = `${Number(exp.date.slice(0, 4)) + p.years}-12-31`;
    if (exp.asOf && exp.asOf > deductibleUntil) {
      share = 0;
      run.warn(`Délai de déduction dépassé (jusqu'au ${deductibleUntil}).`);
    }
  }

  let deductible = vat * share;
  if (exp.type === "credit_note") deductible = -deductible;
  run.step("TVA récupérable", round2(deductible));

  const g = run.rule("VAT_GRILLES_ENTREE");
  let kind = exp.kind && !selfAssessed ? exp.kind : null;
  if (!kind && unitHt > 1000 && INVESTMENT.test(`${text} ${exp.kind || ""}`)) kind = "investment";
  if (kind === "investment") run.rule("VAT_BIEN_INVESTISSEMENT");
  const baseGrid = exp.type === "credit_note"
    ? (exp.original === "intracom_acquisition" || exp.original === "intracom_service" ? g.creditIntracom : g.creditOther)
    : kind === "investment" ? g.investment : kind === "goods" ? g.goods : g.services;
  const declared = round2(ht * usage + vat * usage - Math.abs(deductible));
  return run.finish({
    vat: round2(vat),
    deductible: round2(deductible),
    ht: round2(ht),
    share: round2(share * 10000) / 10000,
    selfAssessedVat: selfAssessed ? round2(vat) : 0,
    deductibleUntil,
    grid: {
      base: baseGrid,
      baseAmount: exp.type === "credit_note" ? round2(ht * usage) : declared,
      selfAssessedBase: selfAssessed ? SELF_ASSESSED_BASE[selfAssessed] : null,
      selfAssessedVat: selfAssessed ? SELF_ASSESSED_DUE[selfAssessed] : null,
      variants: prorata < 1 ? { includingExemptShare: declared, taxedShareOnly: round2((ht * usage + vat * usage) * prorata - Math.abs(deductible)) } : null,
    },
  });
}

/**
 * Payment and filing deadlines of the VAT return covering a date.
 * @param {string} date
 * @param {{ periodicity?: "trimestrielle"|"mensuelle", strict?: boolean, taxYear?: number }} [opts]
 */
export function vatDeadline(date, opts = {}) {
  const run = createRun("VATEngine.deadline", { date, periodicity: opts.periodicity }, opts);
  const p = run.rule("VAT_PERIODICITE");
  const d = run.rule("VAT_DELAI_DEPOT");
  const at = new Date(`${date}T00:00:00Z`);
  const year = at.getUTCFullYear();
  const month = at.getUTCMonth() + 1;
  const q = Math.floor((month - 1) / 3) + 1;
  const monthly = opts.periodicity === "mensuelle";
  const lastMonth = monthly ? month : q * 3;
  const y = lastMonth === 12 ? year + 1 : year;
  const m = lastMonth === 12 ? 1 : lastMonth + 1;
  const due = nextWorkingDay(iso(y, m, p.dueDay));
  const summer = monthly ? d.summerFiling[String(lastMonth).padStart(2, "0")] : q === 2 ? d.summerFiling.Q2 : null;
  const filingDue = summer ? nextWorkingDay(`${year}-${summer}`) : due;
  if (summer) run.step("Report d'été du dépôt", filingDue);
  return run.finish({ quarter: `T${q}`, month: monthly ? month : null, year, due, filingDue, period: monthly ? `${year}-${String(month).padStart(2, "0")}` : `T${q} ${year}` });
}

/**
 * Next VAT return still to file on `date`: the previous period's return until its deadline has passed,
 * otherwise the current period's.
 * @param {string} date ISO date
 */
export function nextVatDeadline(date, opts = {}) {
  const at = new Date(`${date}T00:00:00Z`);
  const monthly = opts.periodicity === "mensuelle";
  const firstOfPeriod = monthly ? at.getUTCMonth() : Math.floor(at.getUTCMonth() / 3) * 3;
  const prevEnd = new Date(Date.UTC(at.getUTCFullYear(), firstOfPeriod, 0)).toISOString().slice(0, 10);
  const prev = vatDeadline(prevEnd, opts);
  const last = prev.result.filingDue > prev.result.due ? prev.result.filingDue : prev.result.due;
  return last >= date ? prev : vatDeadline(date, opts);
}

/**
 * Taxable-person category and VAT obligations.
 * @param {{ annualTurnover?: number, activity?: string, franchiseOpted?: boolean, forfaitActivity?: boolean }} i
 */
export function vatRegime(i, opts = {}) {
  const run = createRun("VATEngine.regime", i, opts);
  const cat = run.rule("VAT_REGIMES_ASSUJETTIS");
  const activity = (i.activity || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (cat.exemptActivities.some((a) => activity.includes(a))) {
    return run.finish({ regime: "exonere", chargesVat: false, deductsVat: false, filesReturns: false, invoiceMention: null });
  }
  const f = run.rule("VAT_FRANCHISE");
  if (i.annualTurnover === undefined) {
    run.missing({ field: "vat.annualTurnover", question: "Quel chiffre d'affaires HTVA prévois-tu sur l'année ?", impact: "Détermine ton régime TVA." });
  } else if (i.franchiseOpted && i.annualTurnover <= f.threshold) {
    return run.finish({ regime: "franchise", chargesVat: false, deductsVat: false, filesReturns: false, invoiceMention: "Assujetti soumis au régime de la franchise - T.V.A. non applicable" });
  } else if (i.franchiseOpted) {
    run.warn(`Chiffre d'affaires au-delà de ${f.threshold} € : la franchise n'est plus possible.`);
  }
  let regime = "normal";
  if (i.forfaitActivity && i.annualTurnover !== undefined) {
    const p = run.rule("VAT_REGIME_FORFAITAIRE");
    if (i.annualTurnover <= p.turnoverCap) regime = "forfait_possible";
    else if (i.annualTurnover <= p.turnoverCapAlt) {
      regime = "forfait_possible";
      run.conflict("CONFLICT_TVA_FORFAIT_PLAFOND", "Plafond du régime forfaitaire à confirmer.");
    }
  }
  return run.finish({ regime, chargesVat: true, deductsVat: true, filesReturns: true, invoiceMention: null });
}

/** Late-payment interest. @param {number} amount VAT paid late @param {number} months started months of delay */
export function vatLateInterest(amount, months, opts = {}) {
  const run = createRun("VATEngine.interest", { amount, months }, opts);
  const p = run.rule("VAT_INTERETS_RETARD");
  const base = Math.floor(amount / 10) * 10;
  const monthly = round2(base * p.monthlyRate);
  const fullMonths = Math.ceil(months);
  const total = monthly < p.minMonthly ? 0 : round2(monthly * fullMonths);
  run.step("Base arrondie", base);
  run.step("Intérêt mensuel", monthly);
  return run.finish({ base, monthly, months: fullMonths, total });
}

/**
 * VAT return for a period: grids of the periodic return, balance, periodicity, deadlines, advances and refund.
 * @param {{ invoices?: VatInvoice[], expenses?: VatExpense[], annualTurnover?: number, date?: string, paidAdvances?: number,
 *   regularisations?: { state?: number, declarant?: number }, previousQuarterGrid71?: number, decemberAdvance?: number,
 *   refundRequested?: boolean }} input
 */
export function computeVatReturn(input, opts = {}) {
  const run = createRun("VATEngine", input, opts);
  const invoices = (input.invoices || []).map((i) => run.absorb(invoiceVat(i, opts)));
  const expenses = (input.expenses || []).map((e) => run.absorb(expenseVat(e, opts)));
  const collected = round2(invoices.reduce((s, r) => s + r.result.vat, 0));
  const deductible = round2(expenses.reduce((s, r) => s + r.result.deductible, 0));

  run.rule("VAT_DECLARATION_CADRES");
  run.rule("VAT_GRILLES_TAXES_DUES");
  run.rule("VAT_GRILLES_DEDUCTIBLES");
  /** @type {Record<string, number>} */
  const grids = {};
  const add = (k, v) => { if (k && v) grids[k] = round2((grids[k] || 0) + v); };
  invoices.forEach(({ result: r }) => {
    add(r.grid.base, r.ht);
    if (r.grid.vat === "54") add("54", r.vat);
    if (r.grid.vat === "64") add("64", -r.vat);
  });
  expenses.forEach(({ result: r }, i) => {
    const credit = input.expenses?.[i].type === "credit_note";
    add(r.grid.base, r.grid.baseAmount);
    if (credit) add("63", -r.deductible);
    else add("59", r.deductible);
    if (r.grid.selfAssessedBase) add(r.grid.selfAssessedBase, r.ht);
    if (r.grid.selfAssessedVat) add(r.grid.selfAssessedVat, r.selfAssessedVat);
  });
  add("61", input.regularisations?.state || 0);
  add("62", input.regularisations?.declarant || 0);
  const sum = (keys) => round2(keys.reduce((s, k) => s + (grids[k] || 0), 0));
  const XX = sum(["54", "55", "56", "57", "61", "63"]);
  const YY = sum(["59", "62", "64"]);
  run.rule("VAT_GRILLES_SOLDE");
  run.rule("VAT_SOLDE_DECLARATION");
  const balance = round2(XX - YY);
  grids.XX = XX;
  grids.YY = YY;
  if (balance >= 0) grids["71"] = balance;
  else grids["72"] = -balance;
  run.step("TVA collectée", collected);
  run.step("TVA récupérable", deductible);
  run.step("Total XX (taxes dues)", XX);
  run.step("Total YY (taxes déductibles)", YY);
  run.step("Solde", balance);

  const period = run.rule("VAT_PERIODICITE");
  /** @type {"trimestrielle"|"mensuelle"} */
  let periodicity = "trimestrielle";
  if (input.annualTurnover === undefined) {
    run.missing({ field: "vat.annualTurnover", question: "Quel chiffre d'affaires HTVA prévois-tu sur l'année ?", impact: "Détermine si la déclaration TVA est mensuelle ou trimestrielle." });
  } else if (input.annualTurnover > period.quarterlyThresholdAlt) {
    periodicity = "mensuelle";
  } else if (input.annualTurnover > period.quarterlyThreshold) {
    periodicity = "mensuelle";
    run.conflict("CONFLICT_TVA_SEUIL_MENSUEL", "Plafond de la déclaration trimestrielle à confirmer.");
  }
  const deadline = input.date ? run.absorb(vatDeadline(input.date, { ...opts, periodicity })).result : null;

  const advances = input.paidAdvances || 0;
  if (advances) run.rule("VAT_PROVISION_PAIEMENT");
  /** @type {{ due: string, amount: number }[]} */
  const advanceSchedule = [];
  if (input.previousQuarterGrid71 !== undefined && periodicity === "trimestrielle" && deadline) {
    const p = run.rule("VAT_ACOMPTES");
    const amount = round2(input.previousQuarterGrid71 * p.quarterlyShare);
    const q = Number(deadline.quarter.slice(1));
    if (amount > 0) [q * 3 - 1, q * 3].forEach((m) => advanceSchedule.push({ due: nextWorkingDay(iso(deadline.year, m, p.quarterlyDueDay)), amount }));
  }
  if (input.decemberAdvance !== undefined && periodicity === "mensuelle") {
    run.rule("VAT_ACOMPTES");
    add("91", input.decemberAdvance);
  }

  /** @type {null|{ credit: number, threshold: number, eligible: boolean|null }} */
  let refund = null;
  if (balance < 0) {
    const p = run.rule("VAT_RESTITUTION_CREDIT");
    const yearEnd = deadline ? deadline.quarter === "T4" && (periodicity === "trimestrielle" || deadline.month === 12) : false;
    const threshold = yearEnd ? p.yearEnd : periodicity === "mensuelle" ? p.monthly : p.quarterly;
    const credit = -balance;
    let eligible = null;
    if (input.refundRequested === undefined) run.warn("Crédit de TVA : coche « demande de restitution » pour être remboursé, sinon il est reporté.");
    else eligible = input.refundRequested && credit >= threshold;
    if (credit < threshold) run.warn(`Crédit inférieur à ${threshold} € : reporté à la période suivante.`);
    refund = { credit, threshold, eligible };
  }

  return run.finish({
    collected,
    deductible,
    balance,
    toPay: round2(Math.max(0, balance - advances)),
    toRecover: round2(Math.max(0, -(balance - advances))),
    periodicity,
    deadline,
    grids,
    advanceSchedule,
    refund,
    lines: { invoices: invoices.map((r) => r.result), expenses: expenses.map((r) => r.result) },
  });
}

/**
 * Annual client listing (assujettis only, above the reporting threshold).
 * @param {{ client: string, numeroEntreprise?: string|null, ht: number, tauxTva?: number }[]} invoices
 * @param {number} year
 */
export function clientListing(invoices, year, opts = {}) {
  const run = createRun("VATEngine.listing", { count: invoices.length, year }, opts);
  const p = run.rule("VAT_LISTING_CLIENTS");
  const map = new Map();
  invoices.filter((i) => i.numeroEntreprise).forEach((i) => {
    const k = i.numeroEntreprise;
    const cur = map.get(k) || { numeroEntreprise: k, client: i.client, ht: 0, tva: 0 };
    cur.ht = round2(cur.ht + i.ht);
    cur.tva = round2(cur.tva + i.ht * (i.tauxTva ?? 21) / 100);
    map.set(k, cur);
  });
  const clients = Array.from(map.values()).filter((c) => c.ht > p.minTotal);
  return run.finish({ due: `${year + 1}-${p.dueMonthDay}`, clients, nil: clients.length === 0 });
}
