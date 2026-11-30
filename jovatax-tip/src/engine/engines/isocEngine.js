// @ts-check
/**
 * Belgian ISOC estimate — PME-first path from engine corpus.
 * Personalized by legal form / entity status. Never invent rates.
 * Source filenames stay in KB only (sanitizer strips them from chat).
 */
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";
import {
  ISOC_ENTITY_TYPES,
  IPM_ENTITY_TYPES,
  IPP_ENTITY_TYPES,
  directorMinRemuneration,
} from "../kb/isoc.js";

/**
 * @typedef {"srl"|"sprl"|"sa"|"sc"|"snc"|"scs"|"commva"|"societe"|"asbl"|"aisbl"|"fondation"|"personne_physique"|"independant"|"pp"|string} LegalForm
 *
 * @typedef {Object} RdtDividend
 * @property {number} amount
 * @property {number} [participationShare]  0–1
 * @property {number} [participationValue]
 * @property {number} [holdingYears]
 * @property {boolean} [normalTaxRegime]    distributrice normalement taxée
 *
 * @typedef {Object} IsocInput
 * @property {number} [taxYear]
 * @property {LegalForm} [legalForm]
 * @property {string} [taxpayerType]        dirigeant | independant | …
 * @property {string} [sector]              métier / secteur (personalization only)
 * @property {number} [taxableProfit]       bénéfice imposable (BI) déjà déterminé
 * @property {number} [accountingProfit]    résultat comptable avant ISOC (si BI absent)
 * @property {number} [dna]                 disallowed expenses added back
 * @property {RdtDividend[]} [rdtDividends]
 * @property {number} [directorRemuneration]
 * @property {number} [dividendsDistributed]
 * @property {number} [paidUpCapital]
 * @property {number} [turnover]
 * @property {number} [workersFte]
 * @property {number} [balanceTotal]
 * @property {number} [atnDirectors]
 * @property {number} [directorsTotalRemuneration]  rémunération totale dirigeants (ATN inclus)
 * @property {boolean} [isFinancialHolding]
 * @property {number} [participationsShareOfAssets]  0–1
 * @property {boolean} [operationalSubsidiaryException]
 * @property {number} [legalReserveExisting]
 * @property {number} [capitalForReserve]
 * @property {"free"|"starter"|"plus"|"pro"|"business"|"essentiel"|"premium"} [plan]
 * @property {string} [role]
 */

/** @param {string} [form] */
export function normalizeLegalForm(form) {
  if (!form) return null;
  const f = String(form).toLowerCase().trim().replace(/\s+/g, "_");
  const aliases = { sprl: "sprl", srl: "srl", sa: "sa", nv: "sa", bv: "srl", asbl: "asbl", vzw: "asbl", pp: "personne_physique", personnephysique: "personne_physique" };
  return aliases[f] || f;
}

/** @param {string|null} form */
export function resolveTaxRegime(form) {
  if (!form) return { regime: "unknown", reason: "forme_juridique_manquante" };
  if (IPP_ENTITY_TYPES.includes(form) || form === "personne_physique") {
    return { regime: "ipp", reason: "personne_physique" };
  }
  if (IPM_ENTITY_TYPES.includes(form)) {
    return { regime: "ipm", reason: "asbl_ou_fondation" };
  }
  if (ISOC_ENTITY_TYPES.includes(form)) {
    return { regime: "isoc", reason: "societe" };
  }
  return { regime: "unknown", reason: "forme_non_reconnue" };
}

/**
 * PME size test (art. 1:24 CSA) — syllabus thresholds.
 * @param {IsocInput} i
 * @param {{ raise: Function, rule: Function, missing: Function }} run
 */
function assessPmeSize(i, run) {
  const p = run.rule("ISOC_PME_CONDITIONS");
  const missingSize = [];
  if (i.workersFte === undefined) missingSize.push("activity.workersFte");
  if (i.turnover === undefined) missingSize.push("income.expectedAnnualRevenue");
  if (i.balanceTotal === undefined) missingSize.push("accounting.balanceTotal");
  if (missingSize.length) {
    missingSize.forEach((field) => {
      run.missing({
        field,
        question:
          field.includes("workers") ? "Combien d'équivalents temps plein (ETP) dans la société ?"
            : field.includes("Revenue") ? "Quel est le chiffre d'affaires annuel HTVA de la société ?"
              : "Quel est le total du bilan ?",
        impact: "Les critères PME déterminent l'accès au taux réduit de 20 %.",
      });
    });
    return { isPme: null, reasons: ["taille_incomplete"] };
  }
  if ((i.workersFte || 0) > p.autoLargeWorkers) {
    return { isPme: false, reasons: ["effectif_gt_100"] };
  }
  let exceeded = 0;
  if ((i.workersFte || 0) > p.pmeWorkersMax) exceeded += 1;
  if ((i.turnover || 0) > p.pmeTurnoverMax) exceeded += 1;
  if ((i.balanceTotal || 0) > p.pmeBalanceMax) exceeded += 1;
  return { isPme: exceeded <= 1, reasons: exceeded <= 1 ? ["pme_ok"] : ["plus_dun_critere"] };
}

/**
 * @param {RdtDividend[]} dividends
 * @param {{ raise: Function, rule: Function, conflict: Function, step: Function }} run
 */
function applyRdt(dividends, run) {
  if (!dividends.length) {
    return { eligibleBase: 0, ineligibleBase: 0, deductionApplied: 0, deductionPending: false };
  }
  const p = run.rule("ISOC_RDT");
  run.conflict("CONFLICT_ISOC_RDT_TAUX", "Taux de déduction RDT : 100 % (syllabus) vs 95 % (fiche réforme) — montant non figé.");
  let eligible = 0;
  let ineligible = 0;
  for (const d of dividends) {
    const shareOk = (d.participationShare || 0) >= p.participationMin;
    const valueOk = (d.participationValue || 0) >= p.valueMin;
    const holdOk = (d.holdingYears || 0) >= p.holdingYearsMin;
    const taxOk = d.normalTaxRegime !== false;
    if ((shareOk || valueOk) && holdOk && taxOk) {
      eligible += d.amount || 0;
    } else {
      ineligible += d.amount || 0;
    }
  }
  eligible = round2(eligible);
  ineligible = round2(ineligible);
  // Do not invent 100% vs 95%: expose eligible base only; deduction amount requires accountant if > 0
  if (eligible > 0) {
    run.raise("ACCOUNTANT_REQUIRED", "RDT : dividendes éligibles identifiés — taux de déduction (100 % vs 95 %) non tranché dans le corpus.");
    run.raise("ESTIMATE", "Base RDT éligible calculée ; la déduction chiffrée n'est pas confirmée.");
  }
  if (eligible) run.step("Dividendes éligibles RDT (base)", eligible, "ISOC_RDT");
  return { eligibleBase: eligible, ineligibleBase: ineligible, deductionApplied: 0, deductionPending: eligible > 0 };
}

/**
 * Legal reserve allocation (corpus réserves + ACC).
 * @param {{ netProfit: number, capital: number, existingReserve?: number }} i
 * @param {{ rule: Function, step: Function }} run
 */
export function computeLegalReserveIsoc(i, run) {
  const p = run.rule("ISOC_RESERVE_LEGALE");
  run.rule("ISOC_RESERVES_TYPES");
  const target = round2((i.capital || 0) * p.capShare);
  const existing = i.existingReserve || 0;
  const room = Math.max(0, target - existing);
  const allocation = round2(Math.min((i.netProfit || 0) * p.rate, room));
  if (allocation > 0) run.step("Affectation réserve légale", allocation, "ISOC_RESERVE_LEGALE");
  return { allocation, target, existing, distributableHint: "seules_reserves_disponibles" };
}

/**
 * PME ISOC estimate.
 * @param {IsocInput} input
 * @param {{ strict?: boolean, profile?: any }} [opts]
 */
export function estimateIsoc(input = {}, opts = {}) {
  const run = createRun("IsocEngine", input, { ...opts, taxYear: input.taxYear });
  const taxYear = run.ctx.taxYear;
  const form = normalizeLegalForm(input.legalForm);
  run.rule("ISOC_SCOPE_ENTITY");

  if (!form) {
    run.missing({
      field: "activity.legalForm",
      question: "Quelle est la forme juridique (SRL, SA, ASBL, personne physique…) ?",
      impact: "ISOC, IPM ou IPP ne s'appliquent pas au même cas.",
    });
  }

  const route = resolveTaxRegime(form);
  if (route.regime === "ipp") {
    run.raise("ESTIMATE", "Personne physique / indépendant : l'ISOC ne s'applique pas — utiliser l'estimation IPP.");
    return run.finish({
      computed: false,
      regime: "ipp",
      legalForm: form,
      message: "Ce profil relève de l'IPP, pas de l'ISOC.",
      personalized: { legalForm: form, taxpayerType: input.taxpayerType || null, sector: input.sector || null, plan: input.plan || null, role: input.role || null },
    });
  }
  if (route.regime === "ipm") {
    run.raise("ACCOUNTANT_REQUIRED", "ASBL / fondation : en principe IPM, pas ISOC — cas limites à faire vérifier.");
    return run.finish({
      computed: false,
      regime: "ipm",
      legalForm: form,
      message: "Profil non lucratif : IPM (pas d'estimation ISOC automatique).",
      personalized: { legalForm: form, taxpayerType: input.taxpayerType || null, sector: input.sector || null, plan: input.plan || null, role: input.role || null },
    });
  }
  if (route.regime === "unknown") {
    run.raise("ACCOUNTANT_REQUIRED", "Forme juridique non reconnue pour l'ISOC — vérification professionnelle.");
    return run.finish({ computed: false, regime: "unknown", legalForm: form });
  }

  // --- ISOC PME path ---
  run.rule("ISOC_TAUX_ORDINAIRE");
  const reduced = run.rule("ISOC_TAUX_REDUIT_PME");
  const ccc = run.rule("ISOC_CCC");
  run.rule("ISOC_SCHEMA_DEDUCTIONS");

  let bi = input.taxableProfit;
  if (bi === undefined || bi === null) {
    if (input.accountingProfit !== undefined) {
      const dna = input.dna || 0;
      bi = round2(Math.max(0, input.accountingProfit + dna));
      run.step("Résultat fiscal de période (RC + DNA, hors déductions avancées)", bi);
      run.raise("ESTIMATE", "Bénéfice imposable reconstruit depuis le résultat comptable — DPI/DCR/pertes non appliquées ici.");
    } else {
      run.missing({
        field: "tax.taxableProfit",
        question: "Quel est le bénéfice imposable de la société (après DNA et déductions) ?",
        impact: "Sans BI, l'ISOC PME ne peut pas être estimé.",
      });
      bi = null;
    }
  }

  const rdt = applyRdt(input.rdtDividends || [], run);
  // Honesty: do not subtract inventeds RDT % from BI; only note eligible base
  if (rdt.deductionPending && bi != null) {
    run.warn("Dividendes RDT éligibles détectés : la déduction n'est pas retirée du BI tant que le taux 100 %/95 % n'est pas tranché.");
  }

  const size = assessPmeSize(input, run);
  const minRem = directorMinRemuneration(taxYear);
  run.rule("ISOC_PME_CONDITIONS");

  let reducedEligible = true;
  /** @type {string[]} */
  const reducedBlockers = [];

  if (size.isPme === false) {
    reducedEligible = false;
    reducedBlockers.push("pas_pme");
  } else if (size.isPme === null) {
    reducedEligible = false;
    reducedBlockers.push("taille_incomplete");
  }

  if (input.directorRemuneration === undefined || input.directorRemuneration === null) {
    run.missing({
      field: "activity.directorRemuneration",
      question: "Quelle rémunération brute annuelle perçoit au moins un dirigeant personne physique ?",
      impact: `Le taux réduit PME exige au moins ${minRem.amount} € (ou le BI s'il est inférieur).`,
    });
    reducedEligible = false;
    reducedBlockers.push("remuneration_manquante");
  } else {
    const threshold = bi != null && bi < minRem.amount ? bi : minRem.amount;
    if (input.directorRemuneration < threshold) {
      reducedEligible = false;
      reducedBlockers.push("remuneration_insuffisante");
    }
    if (taxYear >= 2027) {
      run.raise("ESTIMATE", `Rémunération minimale dirigeant ${minRem.amount} € (réforme EI 2027) — à confirmer sur barème officiel.`);
    }
  }

  if (input.dividendsDistributed !== undefined && input.paidUpCapital !== undefined) {
    const cap = run.rule("ISOC_PME_CONDITIONS").dividendCapShareOfCapital * input.paidUpCapital;
    if (input.dividendsDistributed > cap) {
      reducedEligible = false;
      reducedBlockers.push("dividendes_excessifs");
    }
  } else if (reducedEligible) {
    run.missing({
      field: "tax.dividendsVsCapital",
      question: "Quels dividendes ont été distribués, et quel est le capital libéré en début d'exercice ?",
      impact: "Les dividendes ne doivent pas dépasser 13 % du capital libéré pour le taux réduit.",
    });
    // soft: don't hard-block if other conditions ok? Syllabus says cumulative — block
    reducedEligible = false;
    reducedBlockers.push("dividendes_capital_inconnus");
  }

  if (input.isFinancialHolding) {
    reducedEligible = false;
    reducedBlockers.push("holding_exclu");
  }
  if (input.participationsShareOfAssets !== undefined && input.participationsShareOfAssets > 0.5 && !input.operationalSubsidiaryException) {
    reducedEligible = false;
    reducedBlockers.push("participations_gt_50pct");
  }

  if (taxYear >= 2027) {
    run.rule("ISOC_ATN_EXCESS_PME");
    if (input.atnDirectors !== undefined && input.directorsTotalRemuneration) {
      const share = input.atnDirectors / input.directorsTotalRemuneration;
      if (share > 0.2) {
        reducedEligible = false;
        reducedBlockers.push("atn_excessifs");
        run.raise("ESTIMATE", "ATN dirigeants > 20 % de la rémunération totale (EI 2027+) : perte du taux réduit selon réforme.");
      }
    } else if (reducedEligible) {
      run.raise("ESTIMATE", "Test ATN 20 % (EI 2027+) non vérifié — données ATN absentes.");
    }
  }

  /** @type {null|{ brut: number, ccc: number, total: number, ratePath: string }} */
  let tax = null;
  if (bi != null && bi >= 0) {
    let brut;
    let ratePath;
    if (reducedEligible) {
      const bracket = reduced.bracket;
      brut = round2(Math.min(bi, bracket) * reduced.reducedRate + Math.max(0, bi - bracket) * reduced.ordinaryRate);
      ratePath = "pme_reduit";
      run.step("ISOC brut (taux réduit PME)", brut, "ISOC_TAUX_REDUIT_PME");
    } else {
      const ord = run.rule("ISOC_TAUX_ORDINAIRE");
      brut = round2(bi * ord.rate);
      ratePath = "ordinaire_25";
      run.step("ISOC brut (taux ordinaire 25 %)", brut, "ISOC_TAUX_ORDINAIRE");
    }
    const cccAmount = round2(brut * ccc.rate);
    const total = round2(brut * ccc.factor);
    run.step("CCC (3 %)", cccAmount, "ISOC_CCC");
    run.step("ISOC total (brut + CCC)", total);
    run.raise("ESTIMATE", "Estimation ISOC PME sur corpus moteur — ne remplace pas la déclaration ni un expert-comptable.");
    tax = { brut, ccc: cccAmount, total, ratePath };
  }

  const reserve = (input.capitalForReserve !== undefined && bi != null)
    ? computeLegalReserveIsoc({
      netProfit: bi,
      capital: input.capitalForReserve,
      existingReserve: input.legalReserveExisting || 0,
    }, run)
    : null;

  // Keep legacy conflict visible when old ACC rule is still in play for incomplete profiles
  if (bi == null) {
    run.conflict("CONFLICT_ISOC_TAUX", "Sans bénéfice imposable, pas de calcul ISOC fiable.");
    run.raise("ACCOUNTANT_REQUIRED", "L'impôt des sociétés doit être validé par un professionnel.");
  }

  return run.finish({
    computed: tax != null,
    regime: "isoc",
    legalForm: form,
    taxYear,
    taxableProfit: bi,
    pme: { size: size.isPme, reducedEligible, reducedBlockers, directorMinRem: minRem.amount },
    rdt,
    tax,
    legalReserve: reserve,
    personalized: {
      legalForm: form,
      taxpayerType: input.taxpayerType || null,
      sector: input.sector || null,
      plan: input.plan || null,
      role: input.role || null,
    },
  });
}

/**
 * Back-compat entry used by AccountingEngine.corporateTax.
 * @param {IsocInput & { profit?: number }} i
 * @param {{ strict?: boolean }} [opts]
 */
export function corporateTax(i = {}, opts = {}) {
  const taxableProfit = i.taxableProfit ?? i.profit;
  return estimateIsoc({ ...i, taxableProfit }, opts);
}