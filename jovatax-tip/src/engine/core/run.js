// @ts-check
import { ConfidenceTracker } from "./confidence.js";
import { startTrace } from "./trace.js";
import { ruleEngine } from "./ruleEngine.js";
import { conflictById } from "../kb/conflicts.js";

/** @param {import("./confidence.js").ConfidenceTracker} tracker @param {string[]} conflicts @param {string[]} rulesUsed @param {{ taxYear?: number }} ctx @param {boolean} strict */
function finalizeConfidence(tracker, conflicts, rulesUsed, ctx, strict) {
  for (const id of rulesUsed) {
    try {
      const { rule } = ruleEngine.get(id, ctx);
      if (rule.confidence === "LOW") {
        tracker.raise("ESTIMATE", `Règle ${id} : fiabilité documentaire faible, montant indicatif.`);
      }
      const refs = rule.sourceInternal || [];
      const datedTva = refs.some((s) => s.doc === "TVA_SYL" || (s.note && /2015/.test(s.note)));
      if (datedTva && (rule.requiresVerification || rule.conflicts?.length)) {
        tracker.raise("ESTIMATE", "Support TVA de 2015 : montant ou délai à confirmer pour la période en cours.");
      }
      if (id === "TAX_COTISATIONS_SOCIALES_ESTIMATION" && tracker.status === "CONFIRMED") {
        tracker.raise(strict ? "ACCOUNTANT_REQUIRED" : "ESTIMATE", "Cotisations sociales : estimation à 20,5 %, pas le barème officiel.");
      }
    } catch {
      /* règle absente */
    }
  }
  if (tracker.status === "CONFIRMED" && conflicts.some((cid) => conflictById(cid)?.type === "RULE_CONFLICT")) {
    tracker.raise("RULE_CONFLICT", "Au moins un conflit de règles non tranché affecte ce calcul.");
  } else if (tracker.status === "CONFIRMED" && conflicts.length) {
    tracker.raise("ESTIMATE", "Ce calcul repose sur des divergences documentées non tranchées.");
  }
}

/**
 * @typedef {Object} MissingInfo
 * @property {string} field      Progressive-profile field path.
 * @property {string} question   Question asked to the user.
 * @property {string} [impact]   What changes once answered.
 */

/**
 * @typedef {Object} EngineResult
 * @property {any} result
 * @property {{ label: string, value: any, rule?: string }[]} calculation
 * @property {{ id: string, rule: string, taxYear: number|null }[]} applicableRules
 * @property {{ status: import("./confidence.js").Status, message: string, reasons: { status: import("./confidence.js").Status, reason: string }[] }} confidence
 * @property {string[]} warnings
 * @property {MissingInfo[]} missingInformation
 * @property {boolean} accountantRequired
 * @property {string[]} conflicts
 * @property {string} traceId
 */

/**
 * Common execution context shared by every engine: trace, confidence, warnings, missing information.
 * @param {string} engine
 * @param {Record<string, any>} inputs
 * @param {{ strict?: boolean, profile?: Record<string, any>, taxYear?: number }} [opts]
 */
export function createRun(engine, inputs, opts = {}) {
  const tracker = new ConfidenceTracker();
  const t = startTrace(engine, inputs, opts.profile || {});
  /** @type {MissingInfo[]} */
  const missing = [];
  /** @type {string[]} */
  const conflicts = [];
  const ctx = { taxYear: opts.taxYear || ruleEngine.latestTaxYear() };
  const run = { tracker, t, strict: !!opts.strict };

  const api = {
    tracker,
    t,
    ctx,
    /** @param {string} id */
    rule: (id) => ruleEngine.resolve(id, ctx, run),
    /** @param {string} label @param {any} value @param {string} [rule] */
    step: (label, value, rule) => t.step(label, value, rule),
    /** @param {string} w */
    warn: (w) => t.warn(w),
    /** @param {import("./confidence.js").Status} status @param {string} reason */
    raise: (status, reason) => tracker.raise(status, reason),
    /** @param {MissingInfo} m */
    missing: (m) => {
      if (!missing.some((x) => x.field === m.field)) missing.push(m);
      tracker.raise("MISSING_INFORMATION", m.question);
    },
    /**
     * Records an open conflict. The status follows the conflict's documented engine behaviour.
     * @param {string} conflictId @param {string} reason @param {import("./confidence.js").Status} [status]
     */
    conflict: (conflictId, reason, status = "RULE_CONFLICT") => {
      if (!conflicts.includes(conflictId)) conflicts.push(conflictId);
      tracker.raise(status, reason);
    },
    /** @param {EngineResult} child @param {{ steps?: boolean }} [o] Copy the child's steps into this trace. */
    absorb: (child, o = {}) => {
      if (!child) return child;
      if (o.steps) child.calculation.forEach((s) => t.trace.steps.push(s));
      tracker.merge(child.confidence);
      child.warnings.forEach((w) => t.warn(w));
      child.missingInformation.forEach((m) => {
        if (!missing.some((x) => x.field === m.field)) missing.push(m);
      });
      child.conflicts.forEach((c) => !conflicts.includes(c) && conflicts.push(c));
      const childTrace = { calculationId: child.traceId, rulesUsed: child.applicableRules.map((r) => r.id) };
      t.child(childTrace);
      return child;
    },
    /**
     * @param {any} result
     * @returns {EngineResult}
     */
    finish(result) {
      finalizeConfidence(tracker, conflicts, t.trace.rulesUsed, ctx, run.strict);
      const confidence = tracker.toJSON();
      t.finish(result, confidence);
      return {
        result,
        calculation: t.trace.steps,
        applicableRules: t.trace.rulesUsed.map((id) => {
          const { rule } = ruleEngine.get(id, ctx);
          return { id, rule: rule.rule, taxYear: rule.taxYear };
        }),
        confidence,
        warnings: t.trace.warnings.slice(),
        missingInformation: missing,
        accountantRequired: ["ACCOUNTANT_REQUIRED", "RULE_CONFLICT"].includes(confidence.status) ||
          confidence.reasons.some((r) => r.status === "ACCOUNTANT_REQUIRED"),
        conflicts,
        traceId: t.trace.calculationId,
      };
    },
  };
  return api;
}
