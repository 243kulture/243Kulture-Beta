// @ts-check
/**
 * Year-gated honesty gates for the IPP reform (Liantis / loi 15/07/2026).
 * Applies published amounts only; everything else → ESTIMATE / ACCOUNTANT_REQUIRED.
 * ISOC is not implemented here (awaiting user docs).
 */
import {
  LIANTIS_QE_BASE_BY_TAX_YEAR,
  LIANTIS_QUOTIENT_CONJUGAL_REFORM_FROM,
  LIANTIS_QUOTIENT_CONJUGAL_HALF_BY,
  LIANTIS_SINGLE_PARENT_STRICT_FROM,
  LIANTIS_UNEMPLOYMENT_REDUCTION_ENDS,
  LIANTIS_SOFTWARE_COPYRIGHT_FROM,
  resolveLiantisQeBase,
  resolveEntrepreneurialDeduction,
} from "../kb/ippReform.js";
import { round2 } from "../core/math.js";

/**
 * @param {{ raise: Function, rule: Function, step: Function, warn: Function, missing: Function, strict?: boolean }} run
 * @param {number} taxYear
 * @param {number} syllabusBase
 * @returns {{ base: number, reformApplied: boolean, published: boolean }}
 */
export function applyQeBaseReform(run, taxYear, syllabusBase) {
  const resolved = resolveLiantisQeBase(taxYear);
  if (resolved.kind === "pre_reform") {
    return { base: syllabusBase, reformApplied: false, published: true };
  }

  if (resolved.kind === "published") {
    run.rule(
      taxYear === 2026 ? "IPP_REFORM_QE_BASE_2026"
        : taxYear === 2027 ? "IPP_REFORM_QE_BASE_2027"
          : "IPP_REFORM_QE_BASE_2031",
    );
    run.raise("ESTIMATE", `Quotité exemptée de base ${resolved.base} € (EI ${taxYear}) selon synthèse Liantis — à confirmer sur barème officiel SPF.`);
    return { base: resolved.base, reformApplied: true, published: true };
  }

  if (resolved.kind === "intermediate") {
    run.rule("IPP_REFORM_QE_STEPS_UNPUBLISHED");
    run.raise(
      "ACCOUNTANT_REQUIRED",
      `Quotité exemptée EI ${taxYear} : étape intermédiaire de la réforme non chiffrée sur Liantis — montant non inventé (provisoire EI ${resolved.lowerYear} = ${resolved.provisionalBase} €).`,
    );
    run.raise("ESTIMATE", `QE de base provisoire ${resolved.provisionalBase} € (dernier montant Liantis publié avant ${taxYear}).`);
    return { base: resolved.provisionalBase, reformApplied: true, published: false };
  }

  // post_2031_unknown
  run.rule("IPP_REFORM_QE_STEPS_UNPUBLISHED");
  const last = LIANTIS_QE_BASE_BY_TAX_YEAR[2031];
  run.raise("ACCOUNTANT_REQUIRED", `Quotité exemptée EI ${taxYear} : au-delà du calendrier Liantis (2031) — montant non inventé.`);
  run.raise("ESTIMATE", `QE de base provisoire ${last} € (EI 2031 Liantis).`);
  return { base: last, reformApplied: true, published: false };
}

/**
 * Child majorations 1–2 rise; 3+ frozen at EI 2026 — amounts not on Liantis.
 * @param {{ raise: Function, rule: Function, strict?: boolean }} run
 * @param {number} taxYear
 * @param {number} children
 */
export function gateChildMajorations(run, taxYear, children) {
  if (taxYear < 2026 || children <= 0) return;
  run.rule("IPP_REFORM_CHILD_MAJORATIONS");
  run.raise(
    "ACCOUNTANT_REQUIRED",
    "Majorations enfants (réforme) : montants 1–2 enfants / gel à partir de 3 non publiés sur Liantis — barème syllabus conservé, à valider.",
  );
}

/**
 * Marital quotient progressive cut — no invented share/cap.
 * @param {{ raise: Function, rule: Function }} run
 * @param {number} taxYear
 */
export function gateQuotientConjugalReform(run, taxYear) {
  if (taxYear < LIANTIS_QUOTIENT_CONJUGAL_REFORM_FROM) return;
  run.rule("IPP_REFORM_QUOTIENT_CONJUGAL");
  if (taxYear >= LIANTIS_QUOTIENT_CONJUGAL_HALF_BY) {
    run.raise(
      "ACCOUNTANT_REQUIRED",
      `Quotient conjugal EI ${taxYear} : Liantis indique une réduction de moitié — nouveau paramètre non publié, barème antérieur non ajusté.`,
    );
  } else {
    run.raise(
      "ESTIMATE",
      `Quotient conjugal EI ${taxYear} : réduction progressive annoncée (réforme) — calendrier chiffré absent de Liantis, paramètre syllabus conservé.`,
    );
  }
}

/**
 * Single-parent supplement EI 2030+ only if truly living alone with children.
 * @param {{ raise: Function, rule: Function, missing: Function }} run
 * @param {number} taxYear
 * @param {{ status?: string, livesAloneWithChildren?: boolean }} h
 * @param {number} children
 * @param {number} singleParentAmount
 * @returns {number}
 */
export function resolveSingleParentSupplement(run, taxYear, h, children, singleParentAmount) {
  if (children <= 0 || singleParentAmount <= 0) return 0;
  if (taxYear < LIANTIS_SINGLE_PARENT_STRICT_FROM) return singleParentAmount;

  run.rule("IPP_REFORM_PARENT_ISOLE");
  const status = h.status || "isole";
  if (status === "cohabitant_fait") {
    if (h.livesAloneWithChildren === true) {
      run.raise("ESTIMATE", "Majoration parent isolé EI 2030+ : cohabitant de fait déclaré vivant seul avec enfants — à confirmer.");
      return singleParentAmount;
    }
    if (h.livesAloneWithChildren === false) {
      run.raise("ESTIMATE", "Majoration parent isolé refusée (EI 2030+) : cohabitation de fait — conforme Liantis.");
      return 0;
    }
    run.missing({
      field: "household.livesAloneWithChildren",
      question: "Vis-tu réellement seul·e avec tes enfants (sans cohabitation de fait) ?",
      impact: "Depuis l'exercice 2030, la majoration parent isolé ne vaut plus pour les cohabitants de fait.",
    });
    return 0;
  }
  // isole / marie / cohabitant_legal: marie & legal cohab already excluded upstream; isole keeps supplement
  return singleParentAmount;
}

/**
 * Unemployment reduction reform — engine has no reduction table; honesty only.
 * @param {{ raise: Function, rule: Function }} run
 * @param {number} taxYear
 * @param {string} [taxpayerType]
 */
export function gateUnemploymentReduction(run, taxYear, taxpayerType) {
  if (taxpayerType !== "remplacement" || taxYear < 2027) return;
  run.rule("IPP_REFORM_CHOMAGE_REDUCTION");
  if (taxYear >= LIANTIS_UNEMPLOYMENT_REDUCTION_ENDS) {
    run.raise(
      "ACCOUNTANT_REQUIRED",
      "Réduction d'impôt chômage : disparait en EI 2030 (Liantis) — non calculée ici ; impact pension/remplacement à faire vérifier.",
    );
  } else {
    run.raise(
      "ESTIMATE",
      "Réduction d'impôt chômage : diminution progressive dès EI 2027 (Liantis) — barème non publié, non appliqué.",
    );
  }
}

/**
 * Software copyrights re-enter author-rights from 2026 — amounts still from IPP_DROITS_AUTEUR.
 * @param {{ raise: Function, rule: Function }} run
 * @param {number} taxYear
 * @param {{ software?: boolean }} [flags]
 */
export function gateSoftwareCopyrights(run, taxYear, flags = {}) {
  if (taxYear < LIANTIS_SOFTWARE_COPYRIGHT_FROM || !flags.software) return;
  run.rule("IPP_REFORM_DROITS_AUTEUR_LOGICIEL");
  run.raise(
    "ESTIMATE",
    "Droits d'auteur logiciels (réforme 2026) : régime à nouveau applicable — forfait frais réservé aux artistes attestés ; plafonds syllabus à confirmer.",
  );
}

/**
 * Entrepreneurial deduction for independants / liberal professions (published caps only).
 * @param {{ raise: Function, rule: Function, step: Function }} run
 * @param {number} taxYear
 * @param {string} [taxpayerType]
 * @param {number} profitBase  Net professional income before this deduction
 * @returns {number} deduction amount (0 if N/A)
 */
export function applyEntrepreneurialDeduction(run, taxYear, taxpayerType, profitBase) {
  if (taxpayerType !== "independant" && taxpayerType !== "profession_liberale") return 0;
  const params = resolveEntrepreneurialDeduction(taxYear);
  if (!params) return 0;

  run.rule("IPP_REFORM_DEDUCTION_ENTREPRENEURIALE");
  if (!params.exact) {
    run.raise(
      "ACCOUNTANT_REQUIRED",
      `Déduction entrepreneuriale EI ${taxYear} : plafond exact non publié sur Liantis pour cette année — provisoire EI ${params.exactYear} (max ${params.maxBase} €).`,
    );
  } else {
    run.raise("ESTIMATE", `Déduction entrepreneuriale ${params.rate * 100} % plafonnée à ${params.maxBase} € (Liantis EI ${params.exactYear}).`);
  }
  const raw = Math.max(0, profitBase) * params.rate;
  const deduction = round2(Math.min(raw, params.maxBase));
  if (deduction > 0) run.step("Déduction entrepreneuriale (réforme)", deduction, "IPP_REFORM_DEDUCTION_ENTREPRENEURIALE");
  return deduction;
}