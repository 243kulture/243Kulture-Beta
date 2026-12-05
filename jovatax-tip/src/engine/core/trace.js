// @ts-check

const AUDIT_LOG_LIMIT = 200;
/** @type {any[]} */
const auditLog = [];
let counter = 0;

/**
 * Internal calculation trace (audit / maintenance only — never shown to users).
 * calculationId → profile data → rules used → engine → inputs → steps → result → warnings → confidence
 * @param {string} engine
 * @param {Record<string, any>} inputs
 * @param {Record<string, any>} [profileData]
 */
export function startTrace(engine, inputs, profileData = {}) {
  counter += 1;
  const trace = {
    calculationId: `${engine}-${Date.now().toString(36)}-${counter}`,
    engine,
    createdAt: new Date().toISOString(),
    profileData,
    inputs,
    /** @type {string[]} */
    rulesUsed: [],
    /** @type {{ label: string, value: any, rule?: string }[]} */
    steps: [],
    /** @type {string[]} */
    children: [],
    result: null,
    /** @type {string[]} */
    warnings: [],
    confidence: null,
  };
  return {
    trace,
    /** @param {string} ruleId */
    use(ruleId) {
      if (!trace.rulesUsed.includes(ruleId)) trace.rulesUsed.push(ruleId);
    },
    /** @param {string} label @param {any} value @param {string} [rule] */
    step(label, value, rule) {
      trace.steps.push({ label, value, ...(rule ? { rule } : {}) });
      if (rule) this.use(rule);
      return value;
    },
    /** @param {string} w */
    warn(w) {
      if (!trace.warnings.includes(w)) trace.warnings.push(w);
    },
    /** @param {{ calculationId: string, rulesUsed?: string[] }} child */
    child(child) {
      if (!child) return;
      trace.children.push(child.calculationId);
      (child.rulesUsed || []).forEach((r) => this.use(r));
    },
    /** @param {any} result @param {any} confidence */
    finish(result, confidence) {
      trace.result = result;
      trace.confidence = confidence;
      auditLog.push(trace);
      if (auditLog.length > AUDIT_LOG_LIMIT) auditLog.shift();
      return trace;
    },
  };
}

export const getAuditLog = () => auditLog.slice();
/** @param {string} id */
export const getTrace = (id) => auditLog.find((t) => t.calculationId === id);
export const clearAuditLog = () => {
  auditLog.length = 0;
};
