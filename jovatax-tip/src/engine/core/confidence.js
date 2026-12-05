// @ts-check

export const STATUS = /** @type {const} */ ({
  CONFIRMED: "CONFIRMED",
  ESTIMATE: "ESTIMATE",
  MISSING_INFORMATION: "MISSING_INFORMATION",
  ACCOUNTANT_REQUIRED: "ACCOUNTANT_REQUIRED",
  RULE_CONFLICT: "RULE_CONFLICT",
});

/** @typedef {keyof typeof STATUS} Status */

export const STATUS_MESSAGES = {
  CONFIRMED: "Calcul basé sur les informations disponibles.",
  ESTIMATE: "Estimation.",
  MISSING_INFORMATION: "Il manque une information.",
  ACCOUNTANT_REQUIRED: "Une vérification professionnelle est recommandée.",
  RULE_CONFLICT: "Jovatax ne peut pas confirmer ce traitement automatiquement.",
};

const SEVERITY = { CONFIRMED: 0, ESTIMATE: 1, MISSING_INFORMATION: 2, ACCOUNTANT_REQUIRED: 3, RULE_CONFLICT: 4 };

/**
 * Tracks the least certain status reached during a calculation, with reasons.
 */
export class ConfidenceTracker {
  constructor() {
    /** @type {Status} */
    this.status = "CONFIRMED";
    /** @type {{ status: Status, reason: string }[]} */
    this.reasons = [];
  }

  /** @param {Status} status @param {string} reason */
  raise(status, reason) {
    if (!this.reasons.some((r) => r.status === status && r.reason === reason)) this.reasons.push({ status, reason });
    if (SEVERITY[status] > SEVERITY[this.status]) this.status = status;
    return this;
  }

  /** @param {{ status: Status, reasons?: { status: Status, reason: string }[] }} other */
  merge(other) {
    if (!other) return this;
    (other.reasons || []).forEach((r) => this.raise(r.status, r.reason));
    if (SEVERITY[other.status] > SEVERITY[this.status]) this.status = other.status;
    return this;
  }

  toJSON() {
    return { status: this.status, message: STATUS_MESSAGES[this.status], reasons: this.reasons };
  }
}

/** @param {Status} a @param {Status} b */
export const worst = (a, b) => (SEVERITY[a] >= SEVERITY[b] ? a : b);
