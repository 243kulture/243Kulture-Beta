// @ts-check
import { KNOWLEDGE_BASE, CONFLICTS, conflictById } from "../kb/index.js";

const REQUIRED_FIELDS = [
  "id", "domain", "category", "rule", "conditions", "exceptions", "calculation", "taxYear", "validFrom", "validUntil",
  "taxpayerTypes", "confidence", "requiresVerification", "sourceInternal", "tests",
];
export const DOMAINS = ["VAT", "ACCOUNTING", "IPP", "EXPENSE", "INVOICE", "TAX", "ADVISOR"];

/** User-facing names of rule categories, used in confidence reasons. */
const CATEGORY_LABELS = {
  bareme: "barème", deductibilite: "taux de déductibilité", deductible: "TVA récupérable", declaration: "déclaration TVA",
  frais_professionnels: "frais professionnels", famille: "situation familiale", immobilier: "revenus immobiliers", mobilier: "revenus mobiliers",
  divers: "revenus divers", reductions: "réductions d'impôt", cotisations: "cotisations sociales", classification: "classement de la dépense",
  regime: "régime applicable", obligations: "obligations comptables", remuneration: "rémunération", affectation: "affectation du résultat",
  impot_societes: "impôt des sociétés", taux: "taux de TVA", calcul: "base de calcul", facturation: "facturation", operations_particulieres: "opération particulière", transmission: "transmission électronique", resultat: "calcul du résultat",
};

/** @param {import("../kb/rule.js").Rule} rule */
export function validateRule(rule) {
  const errors = REQUIRED_FIELDS.filter((f) => !(f in rule)).map((f) => `${rule.id}: champ manquant ${f}`);
  if (!DOMAINS.includes(rule.domain)) errors.push(`${rule.id}: domaine inconnu ${rule.domain}`);
  if (!["HIGH", "MEDIUM", "LOW"].includes(rule.confidence)) errors.push(`${rule.id}: confiance invalide`);
  if (!rule.sourceInternal.length) errors.push(`${rule.id}: provenance interne absente`);
  if (!rule.tests.length) errors.push(`${rule.id}: aucun test déclaré`);
  if (rule.confidence === "LOW" && !rule.requiresVerification) errors.push(`${rule.id}: confiance faible sans vérification`);
  (rule.conflicts || []).forEach((c) => {
    if (!conflictById(c)) errors.push(`${rule.id}: conflit inconnu ${c}`);
  });
  return errors;
}

export class RuleEngine {
  /** @param {import("../kb/rule.js").Rule[]} rules */
  constructor(rules = KNOWLEDGE_BASE) {
    this.rules = rules;
    this.errors = rules.flatMap(validateRule);
    /** @type {Map<string, import("../kb/rule.js").Rule[]>} */
    this.byId = new Map();
    rules.forEach((r) => {
      const list = this.byId.get(r.id) || [];
      list.push(r);
      list.sort((a, b) => (b.taxYear ?? 0) - (a.taxYear ?? 0));
      this.byId.set(r.id, list);
    });
  }

  /**
   * Returns the version of a rule for the requested tax year.
   * Year-bound rules fall back to the most recent known version (flagged as not exact).
   * @param {string} id
   * @param {{ taxYear?: number }} [ctx]
   */
  get(id, ctx = {}) {
    const versions = this.byId.get(id);
    if (!versions) throw new Error(`Règle inconnue : ${id}`);
    const unbound = versions.find((v) => v.taxYear === null);
    if (unbound) return { rule: unbound, exact: true };
    const wanted = ctx.taxYear;
    if (!wanted) return { rule: versions[0], exact: true };
    const exact = versions.find((v) => v.taxYear === wanted);
    if (exact) return { rule: exact, exact: true };
    const older = versions.find((v) => (v.taxYear ?? 0) < wanted);
    return { rule: older || versions[versions.length - 1], exact: false };
  }

  /** @param {string} id @param {{ taxYear?: number }} [ctx] */
  params(id, ctx) {
    return this.get(id, ctx).rule.calculation.params;
  }

  /**
   * Rules applicable to a profile type, domain/category and period.
   * @param {{ domain?: string, category?: string, taxpayerType?: string, date?: string, taxYear?: number }} q
   */
  applicable(q) {
    return this.rules.filter((r) => {
      if (q.domain && r.domain !== q.domain) return false;
      if (q.category && r.category !== q.category) return false;
      if (q.taxpayerType && !r.taxpayerTypes.includes(q.taxpayerType)) return false;
      if (q.taxYear && r.taxYear !== null && r.taxYear !== q.taxYear) return false;
      if (q.date && r.validFrom && q.date < r.validFrom) return false;
      if (q.date && r.validUntil && r.taxYear === null && q.date > r.validUntil) return false;
      return true;
    });
  }

  /** @param {string} ruleId */
  conflictsFor(ruleId) {
    return CONFLICTS.filter((c) => c.ruleIds.includes(ruleId));
  }

  /** Latest tax year available for year-bound rules. */
  latestTaxYear() {
    return Math.max(...this.rules.map((r) => r.taxYear ?? 0));
  }

  /**
   * Resolves a rule for an engine run: records it in the trace and lowers
   * confidence when the year is not covered or the rule needs verification.
   * @param {string} id
   * @param {{ taxYear?: number }} ctx
   * @param {{ tracker: import("./confidence.js").ConfidenceTracker, t: ReturnType<typeof import("./trace.js").startTrace>, strict?: boolean }} run
   */
  resolve(id, ctx, run) {
    const { rule, exact } = this.get(id, ctx);
    run.t.use(id);
    if (!exact) {
      run.tracker.raise("ESTIMATE", `Montants de l'exercice ${ctx.taxYear} pas encore intégrés : dernière année connue (${rule.taxYear}) utilisée.`);
    }
    if (rule.requiresVerification) {
      const label = CATEGORY_LABELS[rule.category] || rule.category.replace(/_/g, " ");
      run.tracker.raise(run.strict ? "ACCOUNTANT_REQUIRED" : "ESTIMATE", `Paramètre à confirmer (${label}).`);
    }
    return rule.calculation.params;
  }
}

export const ruleEngine = new RuleEngine();
