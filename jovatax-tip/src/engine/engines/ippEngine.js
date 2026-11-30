// @ts-check
import { createRun } from "../core/run.js";
import { applyBrackets, marginalRate, round2, daysRemainingInYear, daysInYear, fullYearsBetween } from "../core/math.js";
import { normalizeTourismRegion, REGIONAL_TOURISM_GAPS } from "../kb/regionalTourism.js";
import {
  applyQeBaseReform,
  gateChildMajorations,
  gateQuotientConjugalReform,
  resolveSingleParentSupplement,
  gateUnemploymentReduction,
  gateSoftwareCopyrights,
  applyEntrepreneurialDeduction,
} from "./ippReformGates.js";

/**
 * @typedef {"salarie"|"dirigeant"|"independant"|"profession_liberale"|"remplacement"} IppTaxpayerType
 *
 * @typedef {Object} MovableItem
 * @property {"dividend"|"interest"|"regulated_savings"} kind
 * @property {number} amount            Net amount received.
 * @property {number} [withholdingRate] Belgian withholding already deducted (0 if none).
 *
 * @typedef {Object} Household
 * @property {"isole"|"marie"|"cohabitant_legal"|"cohabitant_fait"} [status]
 * @property {number|null} [spouseIncome]    Partner's net professional income (undefined = unknown).
 * @property {number} [children]
 * @property {number} [disabledChildren]
 * @property {number} [childrenUnder3]
 * @property {boolean} [childcareDeducted]
 * @property {boolean} [coparenting]
 * @property {number} [dependents65]
 * @property {number} [otherDependents]
 * @property {boolean} [disabledTaxpayer]
 * @property {boolean} [livesAloneWithChildren]  EI 2030+ single-parent gate (réforme IPP).
 *
 * @typedef {Object} IppInput
 * @property {number} [taxYear]
 * @property {IppTaxpayerType} [taxpayerType]
 * @property {number} [professionalIncome]   Gross taxable remuneration, or profit before professional costs.
 * @property {number} [socialContributions]  Self-employed social contributions paid (deductible).
 * @property {number} [realExpenses]         Real professional expenses (already limited to the professional share).
 * @property {number} [commuteKm]
 * @property {Household} [household]
 * @property {MovableItem[]} [movable]
 * @property {PlatformRentalInput[]} [platformRentals]
 * @property {number} [communalRate]
 * @property {{ donations?: number, pensionSavings?: number, pensionRegime?: "classic"|"raised", evPrice?: number, evType?: "car"|"other" }} [reductions]
 * @property {{ softwareCopyrights?: boolean }} [reformFlags]  Optional reform context (e.g. software droits d'auteur).
 */

/**
 * Airbnb / Booking (and similar) platform rental — SPF Finances path.
 * @typedef {Object} PlatformRentalInput
 * @property {number} [taxYear] Exercice d'imposition
 * @property {number} [incomeYear] Année des revenus (defaults taxYear-1)
 * @property {"airbnb"|"booking"|"other"|null} [platform]
 * @property {string} [userStatus] particulier | salarie | independant | dirigeant | proprietaire | …
 * @property {"WL"|"VL"|"BXL"|"wallonie"|"flandre"|"bruxelles"|string|null} [region] Région du bien (hébergement touristique)
 * @property {boolean|null} [tourismRegistered] N° d'enregistrement / aanmelding obtenu
 * @property {string|null} [tourismRegistrationNumber]
 * @property {boolean|null} [hasSpiExtract] Extrait SPI / casier (gap corpus)
 * @property {boolean|null} [hasCommunePermit] Permis / attestation urbanisme communal (gap)
 * @property {boolean|null} [hasFireSafetyAttestation] ASI / ACS / brandveiligheid
 * @property {boolean|null} [hasCivilLiabilityInsurance]
 * @property {boolean|null} [furnished]
 * @property {boolean|null} [offersExtraServices]
 * @property {boolean|null} [professionalActivity]
 * @property {boolean|null} [approvedCollaborativePlatform]
 * @property {boolean|null} [guestIsNaturalPersonPrivateUse]
 * @property {boolean|null} [globalPrice]
 * @property {boolean|null} [hasTaxFiche]
 * @property {number|null} [grossRental] Loyer brut plateforme (hors services si ventilé)
 * @property {number|null} [grossServices] Services bruts si ventilés
 * @property {number|null} [unindexedRC] RC non indexé
 * @property {number|null} [rentalDays]
 * @property {number|null} [daysInYear]
 * @property {number|null} [surfaceShare] 0–1
 * @property {number|null} [ownershipShare] 0–1
 * @property {number|null} [furnitureShare] Override forfait meubles
 * @property {number|null} [furnitureRealCharges]
 * @property {number|null} [servicesRealCharges]
 * @property {number|null} [stayUsualDays] Durée habituelle de séjour (TVA)
 * @property {"hotel"|"motel"|"similar"|null} [establishmentKind]
 * @property {boolean|null} [physicalReception]
 * @property {boolean|null} [linenWeekly]
 * @property {boolean|null} [dailyBreakfast]
 */

const PARTNERED = ["marie", "cohabitant_legal"];

/** Professional expenses: flat-rate vs real, per taxpayer type. */
function professionalExpenses(run, input) {
  const type = input.taxpayerType;
  const gross = Math.max(0, input.professionalIncome || 0);
  const social = Math.max(0, input.socialContributions || 0);
  const real = input.realExpenses;
  const km = input.commuteKm || 0;
  const out = { flat: 0, real: real ?? null, retained: 0, method: "forfait", variants: /** @type {any[]} */ ([]) };

  const longTrip = () => {
    const p = run.rule("IPP_FORFAIT_LONGS_DEPLACEMENTS");
    const tier = p.tiers.find((x) => km >= x.fromKm && km <= x.toKm);
    return tier ? tier.amount : 0;
  };

  if (type === "remplacement") {
    run.rule("IPP_REMPLACEMENT_FRAIS_REELS_SEULS");
    out.retained = real || 0;
    out.method = "reels";
    return out;
  }
  if (type === "salarie") {
    const p = run.rule("IPP_FORFAIT_SALARIE");
    out.flat = Math.min(gross * p.rate, p.cap) + (km >= 75 ? longTrip() : 0);
  } else if (type === "dirigeant") {
    const p = run.rule("IPP_FORFAIT_DIRIGEANT");
    out.flat = Math.min(gross * p.rate, p.cap);
    if (km >= 75) {
      const supplement = longTrip();
      out.variants = [
        { label: "sans forfait complémentaire", flat: round2(out.flat) },
        { label: "avec forfait complémentaire", flat: round2(out.flat + supplement) },
      ];
      run.conflict("CONFLICT_LONGS_DEPLACEMENTS_DIRIGEANT", "Forfait complémentaire pour longs déplacements d'un dirigeant : traitement à confirmer.");
    }
  } else if (type === "profession_liberale") {
    const p = run.rule("IPP_FORFAIT_PROFITS");
    out.flat = Math.min(applyBrackets(Math.max(0, gross - social), p.brackets).total, p.cap);
  } else {
    const p = run.rule("IPP_FORFAIT_BENEFICE");
    out.flat = Math.min(gross * p.rate, p.cap);
  }
  out.flat = round2(out.flat);

  if (real === undefined || real === null) {
    out.retained = out.flat;
    return out;
  }
  const fr = run.rule("IPP_FRAIS_REELS");
  if (fr.autoMaxFor.includes(type)) {
    out.method = real > out.flat ? "reels" : "forfait";
    out.retained = Math.max(real, out.flat);
  } else {
    out.method = "reels";
    out.retained = real;
  }
  return out;
}

/** Exempt quota (quotité exemptée) with family supplements + year-gated reform overlays. */
function exemptQuota(run, h, withChildren) {
  const p = run.rule("IPP_QUOTITE_EXEMPTEE");
  const taxYear = run.ctx.taxYear;
  const qeBase = applyQeBaseReform(run, taxYear, p.base);
  const children = (h.children || 0) + (h.disabledChildren || 0);
  let childPart = 0;
  if (withChildren && children > 0) {
    gateChildMajorations(run, taxYear, children);
    childPart = children <= 4 ? p.children[children] : p.children[4] + (children - 4) * p.perChildAbove4;
    if (!h.childcareDeducted) childPart += (h.childrenUnder3 || 0) * p.childUnder3;
    if (h.coparenting) {
      run.rule("IPP_COPARENTE");
      childPart /= 2;
    }
  }
  const isolated = !PARTNERED.includes(h.status || "isole");
  const rawSingle = withChildren && isolated && children > 0 ? p.singleParent : 0;
  const singleParent = withChildren
    ? resolveSingleParentSupplement(run, taxYear, h, children, rawSingle)
    : 0;
  const dependents = withChildren ? (h.dependents65 || 0) * p.dependent65 : 0;
  const disabled = h.disabledTaxpayer ? p.disabledTaxpayer : 0;
  if (withChildren && (h.otherDependents || 0) > 0) {
    run.raise("ACCOUNTANT_REQUIRED", "Supplément pour autres personnes à charge : montant à confirmer.");
  }
  const base = qeBase.base;
  return {
    base,
    childPart,
    singleParent,
    dependents,
    disabled,
    total: base + childPart + singleParent + dependents + disabled,
    reform: { qeBasePublished: qeBase.published, qeBaseReformApplied: qeBase.reformApplied },
  };
}

/** Tax for one taxable income with its exempt quota. */
function taxOne(run, taxable, qe) {
  const bar = run.rule("IPP_BAREME_PROGRESSIF");
  const qeBar = run.rule("IPP_BAREME_QUOTITE_EXEMPTEE");
  const ib = applyBrackets(taxable, bar.brackets).total;
  const riqe = applyBrackets(qe.total, qeBar.brackets).total;
  const riqeNoChildren = applyBrackets(qe.total - qe.childPart - qe.singleParent - qe.dependents, qeBar.brackets).total;
  const ir = Math.max(0, ib - riqe);
  return { ib: round2(ib), riqe: round2(riqe), riqeChildPart: round2(riqe - riqeNoChildren), ir: round2(ir), marginal: marginalRate(taxable, bar.brackets) };
}

function movableSplit(run, items) {
  const rows = items.map((it) => {
    const rate = it.withholdingRate || 0;
    if (it.kind === "regulated_savings") {
      const p = run.rule("IPP_EPARGNE_REGLEMENTEE");
      run.conflict("CONFLICT_EPARGNE_REGLEMENTEE_PLAFOND", "Plafond d'exonération de l'épargne réglementée à confirmer.");
      const taxable = Math.max(0, it.amount - p.exemption);
      return { ...it, gross: taxable, withheld: 0, distinctRate: p.rate, liberatory: false };
    }
    const gross = rate > 0 ? it.amount / (1 - rate) : it.amount;
    return { ...it, gross: round2(gross), withheld: round2(gross - it.amount), distinctRate: rate || run.rule("IPP_PRECOMPTE_MOBILIER").general, liberatory: rate > 0 };
  });
  const dividends = rows.filter((r) => r.kind === "dividend").reduce((s, r) => s + r.gross, 0);
  let exemptionCredit = 0;
  if (dividends > 0) {
    const p = run.rule("IPP_EXONERATION_DIVIDENDES");
    exemptionCredit = round2(Math.min(dividends, p.threshold) * p.rate);
  }
  return { rows, exemptionCredit };
}

/**
 * Full IPP estimate for a household.
 * @param {IppInput} input
 * @param {{ strict?: boolean, profile?: any }} [opts]
 */
export function computeIPP(input, opts = {}) {
  const run = createRun("IPPEngine", input, { ...opts, taxYear: input.taxYear });
  const h = input.household || {};
  const type = input.taxpayerType;

  if (!type) {
    run.missing({ field: "activity.taxpayerType", question: "Quel est ton statut principal : salarié, indépendant, profession libérale ou dirigeant ?" });
  }
  if (input.professionalIncome === undefined) {
    run.missing({ field: "income.professional", question: "Quel est ton revenu professionnel de l'année (brut imposable ou bénéfice) ?" });
  }

  const expenses = professionalExpenses(run, { ...input, taxpayerType: type || "independant" });
  run.step("Frais forfaitaires", expenses.flat);
  if (expenses.real !== null) run.step("Frais réels", expenses.real, "IPP_FRAIS_REELS");
  run.step(`Frais retenus (${expenses.method})`, round2(expenses.retained));

  const social = Math.max(0, input.socialContributions || 0);
  let profNet = round2(Math.max(0, (input.professionalIncome || 0) - social - expenses.retained));
  run.step("Revenu professionnel net", profNet);

  gateUnemploymentReduction(run, run.ctx.taxYear, type || undefined);
  gateSoftwareCopyrights(run, run.ctx.taxYear, { software: !!input.reformFlags?.softwareCopyrights });

  const entrepreneurialDeduction = applyEntrepreneurialDeduction(run, run.ctx.taxYear, type || undefined, profNet);
  if (entrepreneurialDeduction > 0) {
    profNet = round2(Math.max(0, profNet - entrepreneurialDeduction));
    run.step("Revenu professionnel après déduction entrepreneuriale", profNet);
  }

  // Joint taxation and marital quotient
  const partnered = PARTNERED.includes(h.status || "isole");
  let own = profNet;
  let partner = null;
  let conjugalQuotient = 0;
  if (partnered) {
    run.rule("IPP_IMPOSITION_COMMUNE");
    gateQuotientConjugalReform(run, run.ctx.taxYear);
    if (h.spouseIncome === undefined || h.spouseIncome === null) {
      run.missing({ field: "household.spouseIncome", question: "Quel est le revenu professionnel net de ton/ta partenaire ?", impact: "Le quotient conjugal peut réduire l'impôt du ménage." });
      run.t.use("IPP_QUOTIENT_CONJUGAL");
      run.warn("Calcul sans quotient conjugal ni revenus du partenaire.");
    } else {
      partner = Math.max(0, h.spouseIncome);
      const qc = run.rule("IPP_QUOTIENT_CONJUGAL");
      const total = own + partner;
      const low = Math.min(own, partner);
      if (total > 0 && low < total * qc.share) {
        conjugalQuotient = round2(Math.min(total * qc.share - low, qc.cap));
        if (own >= partner) {
          own -= conjugalQuotient;
          partner += conjugalQuotient;
        } else {
          own += conjugalQuotient;
          partner -= conjugalQuotient;
        }
        run.step("Quotient conjugal attribué", conjugalQuotient, "IPP_QUOTIENT_CONJUGAL");
      }
      if (partner > 0 || own > 0) run.warn("Report éventuel de quotité exemptée inutilisée entre partenaires non calculé.");
    }
  }

  // Movable income: global vs distinct
  const mv = movableSplit(run, input.movable || []);
  const mvGross = round2(mv.rows.reduce((s, r) => s + r.gross, 0));
  const mvWithheld = round2(mv.rows.reduce((s, r) => s + r.withheld, 0));
  if (mv.rows.length) run.rule("IPP_GLOBALISATION_MOBILIER");

  const childrenOnOwn = partner === null || own >= partner;
  const qeOwn = exemptQuota(run, h, childrenOnOwn);
  const qePartner = partner === null ? null : exemptQuota(run, h, !childrenOnOwn);

  const scenario = (globalise) => {
    const taxable = round2(own + (globalise ? mvGross : 0));
    const main = taxOne(run, taxable, qeOwn);
    const other = partner === null ? null : taxOne(run, partner, qePartner);
    const distinctTax = globalise ? 0 : round2(mv.rows.filter((r) => !r.liberatory).reduce((s, r) => s + r.gross * r.distinctRate, 0));
    const refundable = globalise ? mvWithheld : 0;
    return { globalise, taxable, main, other, distinctTax, refundable };
  };
  const distinct = scenario(false);
  const globalS = scenario(true);

  const finalize = (s) => {
    const irTotal = s.main.ir + (s.other ? s.other.ir : 0);
    const unused = Math.max(0, s.main.riqe - s.main.ib);
    const children = (h.children || 0) + (h.disabledChildren || 0);
    const credit = children > 0 && childrenOnOwn
      ? round2(Math.min(unused, s.main.riqeChildPart, run.rule("IPP_CREDIT_IMPOT_ENFANT").capPerChild * children))
      : 0;
    return { ...s, irTotal: round2(irTotal), childCredit: credit };
  };
  const a = finalize(distinct);
  const b = finalize(globalS);
  const cost = (s) => s.irTotal + s.distinctTax - s.refundable - s.childCredit;
  const chosen = mv.rows.length && cost(b) < cost(a) ? b : a;
  if (mv.rows.length) run.step(chosen.globalise ? "Revenus mobiliers globalisés (plus favorable)" : "Revenus mobiliers taxés distinctement", mvGross);

  run.step("Revenu imposable", chosen.taxable);
  run.step("Impôt de base", chosen.main.ib, "IPP_BAREME_PROGRESSIF");
  run.step("Quotité exemptée", qeOwn.total, "IPP_QUOTITE_EXEMPTEE");
  run.step("Réduction pour quotité exemptée", chosen.main.riqe, "IPP_BAREME_QUOTITE_EXEMPTEE");

  // Tax reductions (non refundable)
  const r = input.reductions || {};
  let reductions = 0;
  if (r.donations) {
    const p = run.rule("IPP_REDUCTION_LIBERALITES");
    if (r.donations >= p.minimum) reductions += r.donations * p.rate;
  }
  if (r.pensionSavings) {
    const p = run.rule("IPP_REDUCTION_EPARGNE_PENSION");
    reductions += r.pensionRegime === "raised" ? Math.min(r.pensionSavings, p.raisedCap) * p.raisedRate : Math.min(r.pensionSavings, p.classicCap) * p.classicRate;
  }
  if (r.evPrice) {
    const p = run.rule("IPP_REDUCTION_VEHICULE_ELECTRIQUE");
    reductions += Math.min(r.evPrice * p.rate, r.evType === "car" ? p.capCar : p.capOther);
  }
  reductions = round2(Math.min(reductions, chosen.irTotal));
  if (reductions) run.step("Réductions d'impôt", reductions);

  const stateTax = round2(chosen.irTotal - reductions + chosen.distinctTax);
  run.step("Impôt État", stateTax);

  let communalRate = input.communalRate;
  const communal = run.rule("IPP_TAXE_COMMUNALE");
  if (communalRate === undefined || communalRate === null) {
    communalRate = communal.defaultAssumption;
    run.missing({ field: "identity.commune", question: "Dans quelle commune habitais-tu au 1er janvier ?", impact: "La taxe communale varie selon la commune." });
  }
  const communalTax = round2((chosen.irTotal - reductions) * communalRate);
  run.step(`Taxe communale (${round2(communalRate * 100)} %)`, communalTax, "IPP_TAXE_COMMUNALE");

  const totalTax = round2(stateTax + communalTax);
  const credits = round2(chosen.refundable + chosen.childCredit + mv.exemptionCredit);
  const balance = round2(totalTax - credits);
  run.step("Précomptes et crédits imputables", credits);
  run.step("Solde estimé (positif = à payer)", balance);

  const decl = run.rule("IPP_OBLIGATION_DECLARATION");

  /** @type {any[]} */
  const platformResults = [];
  for (const pr of input.platformRentals || []) {
    const child = platformRentalIncome({ ...pr, taxYear: pr.taxYear ?? input.taxYear }, opts);
    run.absorb(child, { steps: true });
    platformResults.push(child.result);
  }

  return run.finish({
    taxYear: run.ctx.taxYear,
    professionalExpenses: { ...expenses, retained: round2(expenses.retained) },
    professionalNet: profNet,
    entrepreneurialDeduction,
    conjugalQuotient,
    taxableIncome: chosen.taxable,
    partnerTaxableIncome: partner === null ? null : round2(partner),
    baseTax: chosen.main.ib,
    exemptQuota: qeOwn,
    partnerExemptQuota: qePartner,
    exemptReduction: chosen.main.riqe,
    incomeTax: chosen.irTotal,
    partnerIncomeTax: chosen.other ? chosen.other.ir : null,
    reductions,
    movable: { globalised: chosen.globalise, gross: mvGross, withheld: mvWithheld, distinctTax: chosen.distinctTax, exemptionCredit: mv.exemptionCredit },
    childCredit: chosen.childCredit,
    stateTax,
    communalRate,
    communalTax,
    totalTax,
    credits,
    balance,
    marginalRate: chosen.main.marginal,
    declarationRequired: (input.professionalIncome || 0) + mvGross > decl.threshold,
    platformRentals: platformResults,
    variants: expenses.variants.map((v) => {
      const taxable = Math.max(0, (input.professionalIncome || 0) - social - v.flat);
      return { ...v, taxable: round2(taxable), baseTax: taxOne(run, taxable, qeOwn).ib };
    }),
  });
}

/* ---------------------------------------------------------------------------
 * Specific income calculators. Each returns an EngineResult.
 * ------------------------------------------------------------------------- */

/** @param {{ gross: number, kind?: "student"|"childAlimony"|"elderlyPension"|null }} i */
export function dependentStatus(i, opts = {}) {
  const run = createRun("IPPEngine.dependent", i, opts);
  const p = run.rule("IPP_PERSONNE_A_CHARGE");
  const exemption = i.kind ? p.exemptions[i.kind] || 0 : 0;
  const net = run.step("Ressources nettes", round2(Math.max(0, i.gross - exemption) * (1 - p.flatDeduction)));
  return run.finish({ netResources: net, cap: p.netCap, isDependent: net <= p.netCap });
}

/** @param {{ gross: number, realCharges?: number }} i */
export function authorRights(i, opts = {}) {
  const run = createRun("IPPEngine.authorRights", i, opts);
  const p = run.rule("IPP_DROITS_AUTEUR");
  const base = Math.min(i.gross, p.cap);
  const flat = applyBrackets(base, p.charges).total;
  const charges = round2(i.realCharges ?? flat);
  const withholding = round2((base - charges) * p.rate);
  if (i.gross > p.cap) run.conflict("CONFLICT_DROITS_AUTEUR_TAUX_TRANCHE", "Droits d'auteur au-delà du plafond : traitement de l'excédent à confirmer.");
  run.step("Frais", charges);
  run.step("Précompte mobilier", withholding);
  return run.finish({ charges, withholding, excessProfessional: round2(Math.max(0, i.gross - p.cap)) });
}

/** @param {{ capital: number, age: number, paymentDate: string }} i */
export function capitalizedAlimony(i, opts = {}) {
  const run = createRun("IPPEngine.capitalizedAlimony", i, opts);
  const p = run.rule("IPP_RENTE_CAPITALISEE");
  const coef = p.coefficients.find((c) => i.age <= c.maxAge).rate;
  const days = daysRemainingInYear(i.paymentDate);
  const year = Number(i.paymentDate.slice(0, 4));
  const taxable = round2(i.capital * 0.8 * coef * days / daysInYear(year));
  run.step("Coefficient d'âge", coef);
  run.step("Jours", `${days}/${daysInYear(year)}`);
  run.warn("Montant à comparer avec la fiche reçue (arrondi possible).");
  run.t.use("IPP_RENTE_ALIMENTAIRE");
  return run.finish({ coefficient: coef, days, taxableFirstYear: taxable, taxableNextYears: round2(i.capital * 0.8 * coef) });
}

/** @param {{ received: number, rentPaid: number, charges?: number }} i */
export function subletting(i, opts = {}) {
  const run = createRun("IPPEngine.subletting", i, opts);
  const p = run.rule("IPP_SOUS_LOCATION");
  const net = round2(Math.max(0, i.received - i.rentPaid - (i.charges || 0)));
  return run.finish({ net, tax: round2(net * p.rate) });
}

/** @param {{ gross: number, realCharges?: number }} i */
export function advertising(i, opts = {}) {
  const run = createRun("IPPEngine.advertising", i, opts);
  const p = run.rule("IPP_AFFICHAGE");
  const charges = Math.max(i.realCharges || 0, i.gross * p.flatCharges);
  const net = round2(i.gross - charges);
  return run.finish({ net, tax: round2(net * p.rate) });
}

/** @param {{ monthlyRent: number, months?: number, furnitureShare?: number }} i */
export function furnishedRental(i, opts = {}) {
  const run = createRun("IPPEngine.furnishedRental", i, opts);
  const p = run.rule("IPP_IMMO_MEUBLE");
  const annual = i.monthlyRent * (i.months ?? 12);
  const share = i.furnitureShare ?? p.furnitureShare;
  const declared = round2(annual * share * (1 - p.furnitureCharges));
  run.step("Partie mobilière déclarée", declared);
  return run.finish({ annualRent: annual, buildingPart: round2(annual * (1 - share)), furnitureDeclared: declared, tax: round2(declared * p.furnitureRate) });
}

/**
 * Location meublée via Airbnb / Booking (et plateformes similaires) — chemin SPF.
 * Personnalisé selon le statut utilisateur ; ESTIMATE / ACCOUNTANT_REQUIRED si incomplet.
 * Aucun taux inventé : uniquement paramètres publiés SPF (ou forfaits déjà en KB).
 * @param {PlatformRentalInput} i
 * @param {{ strict?: boolean, profile?: any }} [opts]
 */
export function platformRentalIncome(i = {}, opts = {}) {
  const run = createRun("IPPEngine.platformRental", i, { ...opts, taxYear: i.taxYear });
  run.rule("IPP_PLATFORM_RENTAL_DECLARE");
  run.rule("IPP_PLATFORM_RENTAL_PATH_TREE");

  const taxYear = run.ctx.taxYear;
  const incomeYear = i.incomeYear ?? (taxYear ? taxYear - 1 : null);
  const status = String(i.userStatus || opts.profile?.["activity.taxpayerType"]?.value || "").toLowerCase();
  const furnished = i.furnished !== false;
  const tourismCompliance = assessRegionalTourismCompliance(run, i);

  /** @type {Record<string, any>} */
  const boxes = {};
  /** @type {string[]} */
  const path = [];
  /** @type {{ label: string, amount: number|null, rate: number|null, status: string }[]} */
  const lines = [];

  if (!furnished) {
    run.raise("ACCOUNTANT_REQUIRED", "Location non meublée via plateforme : traitement hors arbre meublé SPF — à confirmer.");
    return run.finish({
      path: ["non_furnished"],
      boxes,
      lines,
      incomeYear,
      userStatus: status || null,
      estimateTax: null,
      vatGate: null,
      tourismCompliance,
    });
  }

  if (i.offersExtraServices === undefined || i.offersExtraServices === null) {
    run.missing({
      field: "patrimony.platform.offersExtraServices",
      question: "Proposes-tu des services supplémentaires payants (petit-déjeuner, linge, ménage…) ?",
      impact: "Cela change les cadres de déclaration (VII seul vs XV services / collab).",
    });
  }
  if (i.professionalActivity === undefined || i.professionalActivity === null) {
    run.missing({
      field: "patrimony.platform.professionalActivity",
      question: "Cette activité de location est-elle exercée de manière professionnelle ?",
      impact: "Les locations professionnelles suivent des règles distinctes (revenus professionnels).",
    });
    if (["independant", "dirigeant", "profession_liberale"].includes(status)) {
      run.raise(
        "ESTIMATE",
        "Statut indépendant/dirigeant : la location plateforme peut relever de l'activité professionnelle — à qualifier."
      );
    }
  }

  if (i.hasTaxFiche === false) {
    run.warn("Pas de fiche plateforme : se baser sur les relevés bruts transmis par la plateforme.");
  }

  // —— Activité professionnelle ————————————————————————————————
  if (i.professionalActivity === true) {
    path.push("professional");
    run.rule("IPP_PLATFORM_PROFESSIONAL");
    run.raise(
      "ACCOUNTANT_REQUIRED",
      "Location / services professionnels : ensemble en bénéfices (XVII) ou profits (XVIII) — qualification et montants à faire vérifier."
    );
    const gross = (i.grossRental || 0) + (i.grossServices || 0);
    boxes.professional = {
      cadre: "XVII_or_XVIII",
      codes: ["1600/2600", "1650/2650"],
      gross: gross || null,
    };
    lines.push({ label: "Revenus professionnels plateforme (non calculés)", amount: gross || null, rate: null, status: "ACCOUNTANT_REQUIRED" });
    const vatGate = assessPlatformVat(run, i);
    return run.finish({
      path,
      boxes,
      lines,
      incomeYear,
      userStatus: status || null,
      estimateTax: null,
      vatGate,
      tourismCompliance,
    });
  }

  // —— Économie collaborative (si éligible) ——————————————————————
  const collabEligible =
    i.approvedCollaborativePlatform === true &&
    i.offersExtraServices === true &&
    i.professionalActivity === false;

  if (i.approvedCollaborativePlatform === true && i.offersExtraServices === false) {
    run.rule("IPP_PLATFORM_COLLAB_ELIGIBILITY");
    run.warn("Plateforme collab agréée mais location sans services : régime économie collaborative exclu (SPF).");
  }

  if (i.approvedCollaborativePlatform === true && i.offersExtraServices === null) {
    run.missing({
      field: "patrimony.platform.offersExtraServices",
      question: "Y a-t-il des services (accueil, petit-déjeuner, linge) en plus de la location ?",
      impact: "Sans services, le régime collab est exclu.",
    });
  }

  if (collabEligible) {
    path.push("collaborative");
    run.rule("IPP_PLATFORM_COLLAB_ELIGIBILITY");
    run.rule("IPP_PLATFORM_COLLAB_AGGREGATE_GROSS");
    const caps = run.rule("IPP_PLATFORM_COLLAB_CAPS");
    const cap = incomeYear != null ? caps.capByIncomeYear?.[incomeYear] : null;
    const grossAll =
      i.grossRental != null || i.grossServices != null
        ? Math.max(0, (i.grossRental || 0) + (i.grossServices || 0))
        : null;

    if (grossAll == null) {
      run.missing({
        field: "patrimony.platform.gross",
        question: "Quel est le montant brut total perçu via la plateforme (location + services) ?",
        impact: "En collab, le brut entier se déclare dans la rubrique collaborative.",
      });
    }
    if (cap == null) {
      run.raise(
        "ACCOUNTANT_REQUIRED",
        "Plafond économie collaborative non publié dans le corpus pour cette année de revenus — pas de taux inventé."
      );
    } else if (grossAll != null && grossAll > cap) {
      run.raise(
        "ACCOUNTANT_REQUIRED",
        `Brut collab ${grossAll} € > plafond SPF ${cap} € (${incomeYear}) : en principe revenus professionnels.`
      );
      boxes.collaborative = { cadre: "XV_collab_or_professional", cap, gross: grossAll, overCap: true };
      lines.push({ label: "Collab au-delà du plafond", amount: grossAll, rate: null, status: "ACCOUNTANT_REQUIRED" });
    } else {
      // Pas d'application chiffrée du taux collab syllabus ici sans confirmation du régime :
      // SPF exige le brut entier en rubrique collab ; le taux effectif syllabus reste ESTIMATE.
      run.raise("ESTIMATE", "Régime collab potentiel : montant brut à porter en rubrique collab — taux effectif à confirmer.");
      const collabSyllabus = (() => {
        try {
          return run.rule("IPP_ECONOMIE_COLLABORATIVE");
        } catch {
          return null;
        }
      })();
      let estimateTax = null;
      if (grossAll != null && collabSyllabus) {
        estimateTax = round2(grossAll * collabSyllabus.charges * collabSyllabus.rate);
        run.step("Estimation collab (syllabus, indicative)", estimateTax, "IPP_ECONOMIE_COLLABORATIVE");
      }
      boxes.collaborative = {
        cadre: "XV_collaborative",
        aggregateGross: true,
        skipBoxes: ["III", "VII", "XV_A"],
        cap,
        gross: grossAll,
        overCap: false,
      };
      lines.push({
        label: "Économie collaborative — brut agrégé",
        amount: grossAll,
        rate: collabSyllabus ? collabSyllabus.charges * collabSyllabus.rate : null,
        status: "ESTIMATE",
      });
      const vatGate = assessPlatformVat(run, i);
      return run.finish({
        path,
        boxes,
        lines,
        incomeYear,
        userStatus: status || null,
        estimateTax,
        vatGate,
        tourismCompliance,
      });
    }
    const vatGatePro = assessPlatformVat(run, i);
    return run.finish({
      path,
      boxes,
      lines,
      incomeYear,
      userStatus: status || null,
      estimateTax: null,
      vatGate: vatGatePro,
      tourismCompliance,
    });
  }

  if (i.approvedCollaborativePlatform === null || i.approvedCollaborativePlatform === undefined) {
    // optional — only ask if services are offered
    if (i.offersExtraServices === true) {
      run.missing({
        field: "patrimony.platform.approvedCollaborative",
        question: "La plateforme est-elle agréée pour l'économie collaborative ?",
        impact: "Un régime fiscal spécifique peut s'appliquer à la combinaison location + services.",
      });
    }
  }

  // —— Non professionnel — meublé (+ services éventuels) ——————————
  path.push("non_professional_furnished");
  if (i.professionalActivity === false) path.push(i.offersExtraServices ? "with_services" : "no_services");

  if (i.guestIsNaturalPersonPrivateUse === false) {
    run.raise(
      "ACCOUNTANT_REQUIRED",
      "Locataire ou usage professionnel du bien : règles distinctes (hors chemin particulier usage privé)."
    );
  } else if (i.guestIsNaturalPersonPrivateUse == null) {
    run.missing({
      field: "patrimony.platform.guestPrivateUse",
      question: "Le locataire est-il une personne physique qui n'utilise pas le bien professionnellement ?",
      impact: "Condition du chemin cadre III + meubles (VII) + services (XV).",
    });
  }

  const split = run.rule("IPP_PLATFORM_NONPRO_FURNISHED_SPLIT");
  const furn = run.rule("IPP_PLATFORM_FURNITURE_FORFAIT");
  const rcRule = run.rule("IPP_PLATFORM_RC_TAXABLE");
  run.rule("IPP_PLATFORM_PRORATA");

  if (i.globalPrice === true && i.offersExtraServices === true && (i.grossServices == null || i.grossServices === undefined)) {
    run.rule("IPP_PLATFORM_GLOBAL_PRICE_SPLIT");
    run.missing({
      field: "patrimony.platform.priceSplit",
      question: "Comment ventiler le prix global entre immeuble, meubles et services ?",
      impact: "Sans ventilation, les cadres III / VII / XV ne peuvent pas être estimés correctement.",
    });
    run.raise("ACCOUNTANT_REQUIRED", "Prix global non ventilé : répartition obligatoire selon SPF.");
  }

  // Cadre III — RC
  let declaredRC = null;
  let taxableImmo = null;
  if (i.unindexedRC == null || i.unindexedRC === undefined) {
    run.missing({
      field: "patrimony.unindexedRC",
      question: "Quel est le revenu cadastral non indexé du bien (ou de la partie louée) ?",
      impact: "Code 1106/2106 — base des revenus immobiliers.",
    });
  } else {
    const daysYear = i.daysInYear || (incomeYear ? (incomeYear % 4 === 0 ? 366 : 365) : 365);
    const dayFactor = i.rentalDays != null ? Math.min(1, Math.max(0, i.rentalDays / daysYear)) : 1;
    if (i.rentalDays == null) {
      run.missing({
        field: "patrimony.platform.rentalDays",
        question: "Combien de jours le bien a-t-il été loué via la plateforme cette année ?",
        impact: "Le RC se déclare au prorata des jours de location.",
      });
    }
    const surface = i.surfaceShare == null ? 1 : i.surfaceShare;
    const ownership = i.ownershipShare == null ? 1 : i.ownershipShare;
    declaredRC = round2(i.unindexedRC * surface * dayFactor * ownership);
    const coef = incomeYear != null ? rcRule.indexByIncomeYear?.[incomeYear] : null;
    if (coef == null) {
      run.raise(
        "ACCOUNTANT_REQUIRED",
        "Coefficient d'indexation du RC non publié dans le corpus SPF pour cette année — pas de coefficient inventé."
      );
    } else {
      const indexed = Math.round(declaredRC * coef);
      taxableImmo = round2(indexed * rcRule.builtMarkup);
      run.step("RC déclaré (prorata)", declaredRC, "IPP_PLATFORM_RC_TAXABLE");
      run.step("Base imposable immobilière (RC indexé × 1,4)", taxableImmo, "IPP_PLATFORM_RC_TAXABLE");
      run.raise("ESTIMATE", "Base immobilière calculée selon coefficients SPF publiés — intégration au barème progressif hors de ce sous-moteur.");
    }
  }
  boxes.realEstate = {
    cadre: split.realEstateBox,
    codes: split.realEstateCodes,
    declaredUnindexedRC: declaredRC,
    taxableBase: taxableImmo,
  };
  lines.push({
    label: "Cadre III — RC (base imposable estimée)",
    amount: taxableImmo,
    rate: null,
    status: taxableImmo == null ? "MISSING_INFORMATION" : "ESTIMATE",
  });

  // Cadre VII — meubles
  let furnitureTax = null;
  let furnitureNet = null;
  if (i.grossRental == null || i.grossRental === undefined) {
    run.missing({
      field: "patrimony.platform.grossRental",
      question: "Quel est le loyer brut total perçu via la plateforme (hors services si déjà ventilés) ?",
      impact: "Base du forfait meubles 40 % / 50 %.",
    });
  } else {
    const share = i.furnitureShare ?? furn.furnitureShare;
    const furnitureGross = round2(i.grossRental * share);
    const charges =
      i.furnitureRealCharges != null && i.furnitureRealCharges !== undefined
        ? i.furnitureRealCharges
        : round2(furnitureGross * furn.furnitureCharges);
    furnitureNet = round2(Math.max(0, furnitureGross - charges));
    furnitureTax = round2(furnitureNet * furn.furnitureRate);
    run.step("Loyer brut meubles (forfait)", furnitureGross, "IPP_PLATFORM_FURNITURE_FORFAIT");
    run.step("Revenus nets meubles", furnitureNet, "IPP_PLATFORM_FURNITURE_FORFAIT");
    run.step("Impôt meubles (taux de principe 30 %)", furnitureTax, "IPP_PLATFORM_FURNITURE_FORFAIT");
    run.raise("ESTIMATE", "Impôt meubles au taux de principe 30 % (SPF) — globalisation éventuelle non tranchée ici.");
  }
  boxes.furniture = {
    cadre: split.furnitureBox,
    codes: split.furnitureCodes,
    net: furnitureNet,
    taxEstimate: furnitureTax,
  };
  lines.push({
    label: "Cadre VII — location meubles",
    amount: furnitureTax,
    rate: furn.furnitureRate,
    status: furnitureTax == null ? "MISSING_INFORMATION" : "ESTIMATE",
  });

  // Cadre XV — services (si non collab)
  let servicesTax = null;
  if (i.offersExtraServices === true) {
    path.push("services_divers");
    const svc = run.rule("IPP_PLATFORM_NONPRO_SERVICES");
    if (i.grossServices == null || i.grossServices === undefined) {
      run.missing({
        field: "patrimony.platform.grossServices",
        question: "Quel est le montant brut des services supplémentaires (ménage, petit-déjeuner, linge…) ?",
        impact: "Codes 1200/2200 — revenus divers.",
      });
    } else {
      const netSvc = round2(Math.max(0, i.grossServices - (i.servicesRealCharges || 0)));
      servicesTax = round2(netSvc * svc.distinctRate);
      run.step("Services — base nette", netSvc, "IPP_PLATFORM_NONPRO_SERVICES");
      run.step("Impôt services (taux de principe 33 %)", servicesTax, "IPP_PLATFORM_NONPRO_SERVICES");
      run.raise("ESTIMATE", "Impôt services au taux de principe 33 % (SPF).");
    }
    boxes.services = {
      cadre: svc.servicesBox,
      codes: svc.grossCodes,
      realChargeCodes: svc.realChargeCodes,
      taxEstimate: servicesTax,
    };
    lines.push({
      label: "Cadre XV — services (revenus divers)",
      amount: servicesTax,
      rate: svc.distinctRate,
      status: servicesTax == null ? "MISSING_INFORMATION" : "ESTIMATE",
    });
  }

  const estimateTax = round2((furnitureTax || 0) + (servicesTax || 0));
  const vatGate = assessPlatformVat(run, i);

  return run.finish({
    path,
    boxes,
    lines,
    incomeYear,
    userStatus: status || null,
    estimateTax: furnitureTax == null && servicesTax == null ? null : estimateTax,
    realEstateTaxableBase: taxableImmo,
    vatGate,
    tourismCompliance,
  });
}

/**
 * Conformité hébergement touristique — gate régional WL / VL / BXL.
 * Gaps tip : extrait SPI/casier + permis/attestation urbanisme communaux.
 * @param {ReturnType<typeof createRun>} run
 * @param {PlatformRentalInput} i
 */
export function assessRegionalTourismCompliance(run, i) {
  run.rule("IPP_TOURISM_REGION_GATE");
  run.rule("IPP_TOURISM_GAP_SPI_COMMUNE");

  const region = normalizeTourismRegion(i.region);
  /** @type {{ region: string|null, registrationRequired: boolean|null, checks: { id: string, ok: boolean|null, status: string, label: string }[], gaps: string[], status: string }} */
  const out = {
    region,
    registrationRequired: null,
    checks: [],
    gaps: [REGIONAL_TOURISM_GAPS.spiExtract.id, REGIONAL_TOURISM_GAPS.communePermit.id],
    status: "ESTIMATE",
  };

  if (!region) {
    run.missing({
      field: "patrimony.region",
      question: "Dans quelle région se trouve le bien loué (Wallonie, Vlaanderen ou Bruxelles) ?",
      impact: "L'enregistrement hébergement touristique est régional (WL / VL / BXL).",
    });
    out.status = "MISSING_INFORMATION";
    return out;
  }

  out.registrationRequired = true;

  if (region === "WL") {
    const wl = run.rule("IPP_TOURISM_WL_REGISTER");
    run.rule("IPP_TOURISM_WL_URBANISM_GAP");
    out.checks.push({
      id: "WL_REGISTER",
      ok: i.tourismRegistered === true,
      status: i.tourismRegistered === true ? "ESTIMATE" : i.tourismRegistered === false ? "ACCOUNTANT_REQUIRED" : "MISSING_INFORMATION",
      label: "Enregistrement Tourisme Wallonie",
    });
    if (i.tourismRegistered == null) {
      run.missing({
        field: "patrimony.tourism.registered",
        question: "As-tu enregistré l'hébergement auprès de Tourisme Wallonie avant location ?",
        impact: "Enregistrement obligatoire en Wallonie.",
      });
    } else if (i.tourismRegistered === false) {
      run.raise("ACCOUNTANT_REQUIRED", "Hébergement wallon non enregistré : exploitation non conforme tant que le n° n'est pas obtenu.");
    }
    if (i.hasFireSafetyAttestation == null) {
      run.missing({
        field: "patrimony.tourism.fireSafety",
        question: "Disposes-tu d'une attestation de sécurité-incendie (ASI) ou de contrôle simplifié (ACS) ?",
        impact: "Document requis pour l'enregistrement wallon (sauf exceptions).",
      });
    }
    void wl;
  } else if (region === "VL") {
    const vl = run.rule("IPP_TOURISM_VL_AANMELDING");
    out.checks.push({
      id: "VL_AANMELDING",
      ok: i.tourismRegistered === true,
      status: i.tourismRegistered === true ? "ESTIMATE" : i.tourismRegistered === false ? "ACCOUNTANT_REQUIRED" : "MISSING_INFORMATION",
      label: "Aanmelding Toerisme Vlaanderen",
    });
    if (i.tourismRegistered == null) {
      run.missing({
        field: "patrimony.tourism.registered",
        question: "As-tu aangemeld je logies bij Toerisme Vlaanderen (registratienummer) ?",
        impact: "Aanmelding verplicht, aussi pour Airbnb/Booking occasionnel.",
      });
    } else if (i.tourismRegistered === false) {
      run.raise("ACCOUNTANT_REQUIRED", "Logies flamand non aangemeld : registratienummer requis avant d'accueillir des touristes.");
    }
    void vl;
  } else if (region === "BXL") {
    const bxl = run.rule("IPP_TOURISM_BXL_DOSSIER");
    run.rule("IPP_TOURISM_BXL_CONTROLS");
    out.checks.push({
      id: "BXL_REGISTRATION",
      ok: i.tourismRegistered === true,
      status: i.tourismRegistered === true ? "ESTIMATE" : i.tourismRegistered === false ? "ACCOUNTANT_REQUIRED" : "MISSING_INFORMATION",
      label: "N° d'enregistrement Bruxelles Économie et Emploi",
    });
    if (i.tourismRegistered == null) {
      run.missing({
        field: "patrimony.tourism.registered",
        question: "As-tu obtenu ton numéro d'enregistrement auprès de Bruxelles Économie et Emploi ?",
        impact: "Exploitation autorisée seulement après enregistrement + logo.",
      });
    } else if (i.tourismRegistered === false) {
      run.raise("ACCOUNTANT_REQUIRED", "Hébergement bruxellois sans n° d'enregistrement : dossier de déclaration préalable requis.");
    }
    if (i.hasCivilLiabilityInsurance == null) {
      run.missing({
        field: "patrimony.tourism.rcInsurance",
        question: "As-tu une assurance responsabilité civile exploitant avec preuve de prime à jour ?",
        impact: "Pièce du dossier de déclaration préalable Bruxelles.",
      });
    }
    void bxl;
  }

  // —— Gaps tip : SPI extract + commune permit ————————————————
  const spi = REGIONAL_TOURISM_GAPS.spiExtract;
  const commune = REGIONAL_TOURISM_GAPS.communePermit;

  if (i.hasSpiExtract === true) {
    out.checks.push({
      id: spi.id,
      ok: null,
      status: "ACCOUNTANT_REQUIRED",
      label: `${spi.label} — présence déclarée, validité non vérifiée par le moteur`,
    });
    run.raise("ACCOUNTANT_REQUIRED", "Extrait SPI/casier fourni : validité et modèle à faire vérifier (gap corpus).");
  } else if (i.hasSpiExtract === false) {
    out.checks.push({ id: spi.id, ok: false, status: "MISSING_INFORMATION", label: spi.label });
    run.missing({
      field: "patrimony.tourism.spiExtract",
      question: "As-tu un extrait de casier / SPI récent pour le dossier hébergement ?",
      impact: "Pièce souvent exigée (WL/BXL) — gap corpus, pas de faux « OK ».",
    });
  } else {
    out.checks.push({ id: spi.id, ok: null, status: "MISSING_INFORMATION", label: spi.label });
    run.missing({
      field: "patrimony.tourism.spiExtract",
      question: "Disposes-tu de l'extrait SPI / casier judiciaire requis pour ta région ?",
      impact: "Gap tip : délivrance SPI non automatisée.",
    });
  }

  if (i.hasCommunePermit === true) {
    out.checks.push({
      id: commune.id,
      ok: null,
      status: "ACCOUNTANT_REQUIRED",
      label: `${commune.label} — présence déclarée, conformité communale non vérifiée`,
    });
    run.raise("ACCOUNTANT_REQUIRED", "Permis/attestation urbanisme communal déclaré : contrôle commune hors moteur (gap corpus).");
  } else if (i.hasCommunePermit === false) {
    out.checks.push({ id: commune.id, ok: false, status: "ACCOUNTANT_REQUIRED", label: commune.label });
    run.raise(
      "ACCOUNTANT_REQUIRED",
      "Pas de permis/attestation urbanisme communal : obligation souvent communale (WL/VL/BXL) — à confirmer avec la commune."
    );
  } else {
    out.checks.push({ id: commune.id, ok: null, status: "ACCOUNTANT_REQUIRED", label: commune.label });
    run.raise(
      "ACCOUNTANT_REQUIRED",
      "Permis / attestation d'urbanisme communaux non renseignés — gap tip, jamais inventé."
    );
  }

  const statuses = out.checks.map((c) => c.status);
  if (statuses.includes("ACCOUNTANT_REQUIRED")) out.status = "ACCOUNTANT_REQUIRED";
  else if (statuses.includes("MISSING_INFORMATION")) out.status = "MISSING_INFORMATION";
  else out.status = "ESTIMATE";

  run.step(`Conformité tourisme ${region}`, out.status, "IPP_TOURISM_REGION_GATE");
  return out;
}

/**
 * Gate TVA meublé (SPF) — pas de calcul de TVA inventé ; ESTIMATE / ACCOUNTANT_REQUIRED.
 * @param {ReturnType<typeof createRun>} run
 * @param {PlatformRentalInput} i
 */
function assessPlatformVat(run, i) {
  const vat = run.rule("IPP_PLATFORM_VAT_FURNISHED");
  const months = i.stayUsualDays != null ? i.stayUsualDays / 30 : null;
  /** @type {{ liable: boolean|null, reason: string, status: string }} */
  const gate = { liable: null, reason: "", status: "ESTIMATE" };

  if (months != null && months > vat.exemptAboveMonths) {
    gate.liable = false;
    gate.reason = "Location meublée > 3 mois : exonérée de TVA (SPF).";
    gate.status = "ESTIMATE";
    run.step("TVA meublé", "exonérée (> 3 mois)", "IPP_PLATFORM_VAT_FURNISHED");
    return gate;
  }

  if (months == null) {
    run.missing({
      field: "patrimony.platform.stayUsualDays",
      question: "Quelle est la durée habituelle de séjour (jours) pour ces locations ?",
      impact: "Seuil TVA meublé : plus ou moins de 3 mois.",
    });
    gate.status = "MISSING_INFORMATION";
    gate.reason = "Durée habituelle de séjour inconnue.";
    return gate;
  }

  if (i.establishmentKind === "hotel" || i.establishmentKind === "motel") {
    gate.liable = true;
    gate.reason = "Hôtel/motel < 3 mois : toujours soumis à la TVA (SPF).";
    gate.status = "ACCOUNTANT_REQUIRED";
    run.raise("ACCOUNTANT_REQUIRED", "TVA due (hôtel/motel) : identification, déclarations et comptabilité à faire vérifier.");
    return gate;
  }

  const accessory =
    i.physicalReception === true || i.linenWeekly === true || i.dailyBreakfast === true;
  const accessoryUnknown =
    i.physicalReception == null && i.linenWeekly == null && i.dailyBreakfast == null;

  if (accessoryUnknown || i.establishmentKind == null) {
    run.missing({
      field: "patrimony.platform.vatAccessories",
      question: "Réception physique, linge hebdomadaire ou petit-déjeuner quotidien sont-ils fournis ?",
      impact: "Pour les établissements similaires, un de ces services rend la location < 3 mois soumise à la TVA.",
    });
    gate.status = "MISSING_INFORMATION";
    gate.reason = "Services accessoires / type d'établissement incomplets pour la gate TVA.";
    return gate;
  }

  if (accessory) {
    gate.liable = true;
    gate.reason = "Établissement similaire < 3 mois avec service accessoire : TVA due (SPF).";
    gate.status = "ACCOUNTANT_REQUIRED";
    run.raise("ACCOUNTANT_REQUIRED", "TVA due (meublé < 3 mois + service accessoire) — obligations TVA à faire vérifier.");
  } else {
    gate.liable = false;
    gate.reason = "Pas de service accessoire listé : hors cas TVA « établissements similaires » (SPF).";
    gate.status = "ESTIMATE";
  }
  return gate;
}

/** @param {{ capital: number, startMonth: number }} i  startMonth 1-12 */
export function lifeAnnuity(i, opts = {}) {
  const run = createRun("IPPEngine.lifeAnnuity", i, opts);
  const p = run.rule("IPP_RENTE_VIAGERE");
  const months = 12 - i.startMonth + 1;
  const income = round2(i.capital * p.rate * months / 12);
  return run.finish({ months, taxable: income, tax: round2(income * p.taxRate) });
}

/** @param {{ indexedRC: number, region: "flandre"|"wallonie"|"bruxelles", additionalCentimes?: number }} i */
export function propertyWithholding(i, opts = {}) {
  const run = createRun("IPPEngine.propertyWithholding", i, opts);
  const p = run.rule("IPP_PRECOMPTE_IMMOBILIER");
  if (i.additionalCentimes === undefined) {
    run.missing({ field: "patrimony.additionalCentimes", question: "Quels sont les centimes additionnels de la commune du bien ?" });
  }
  const base = i.indexedRC * p.regional[i.region];
  const amount = round2(base * (1 + (i.additionalCentimes || 0) / 100));
  return run.finish({ regionalBase: round2(base), amount });
}

/**
 * @param {{ salePrice: number, saleCosts?: number, purchasePrice: number, purchaseCosts?: number, works?: number,
 *   purchaseDate: string, saleDate: string, built: boolean, exempt?: "habitation_propre"|"heritage"|null }} i
 */
export function realEstateGain(i, opts = {}) {
  const run = createRun("IPPEngine.realEstateGain", i, opts);
  const p = run.rule("IPP_PLUS_VALUE_IMMOBILIERE");
  const years = fullYearsBetween(i.purchaseDate, i.saleDate);
  if (i.exempt) {
    run.step("Exonération", i.exempt);
    return run.finish({ years, taxable: false, gain: 0, rate: 0, tax: 0 });
  }
  const scale = i.built ? p.built : p.unbuilt;
  const band = scale.find((s) => years < s.maxYears);
  const costs = Math.max(i.purchaseCosts ?? 0, i.purchasePrice * p.flatCosts);
  const revalued = (i.purchasePrice + costs) * (1 + p.yearlyIndex * years);
  if (i.works) run.conflict("CONFLICT_PLUS_VALUE_TRAVAUX", "Prise en compte des travaux dans la plus-value : à vérifier.");
  const gain = round2(Math.max(0, i.salePrice - (i.saleCosts || 0) - revalued - (i.works || 0)));
  run.step("Années entières de détention", years);
  run.step("Prix d'acquisition revalorisé", round2(revalued));
  run.step("Plus-value", gain);
  if (!band) return run.finish({ years, taxable: false, gain, rate: 0, tax: 0 });
  return run.finish({ years, taxable: true, gain, rate: band.rate, tax: round2(gain * band.rate) });
}

/** @param {number} foreignRate @param {number} [beRate] */
export function foreignDividendPressure(foreignRate, beRate, opts = {}) {
  const run = createRun("IPPEngine.foreignDividend", { foreignRate, beRate }, opts);
  const be = beRate ?? run.rule("IPP_PRECOMPTE_MOBILIER").general;
  run.rule("IPP_DIVIDENDE_ETRANGER");
  return run.finish({ pressure: round2((foreignRate + (1 - foreignRate) * be) * 10000) / 10000 });
}
