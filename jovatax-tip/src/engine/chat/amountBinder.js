// @ts-check
/**
 * A3 — Binder montants : tout montant exposé lié à un engineRunId.
 * 0 orphelin ; badges ESTIMATE/CONFIRMED/… ; sanitizer anti-fuite.
 * Pas d'écriture journal / OCR commit (hors A1–A3).
 */
import { sanitize, containsForbidden } from "./sanitizer.js";
import { parseAmount } from "./intent.js";
import { STATUS } from "../core/confidence.js";

/** @typedef {"CONFIRMED"|"ESTIMATE"|"MISSING_INFORMATION"|"ACCOUNTANT_REQUIRED"|"RULE_CONFLICT"} AmountConfidence */
/** @typedef {import("./actionPhases.js").ActionPhase} ActionPhase */

/** Phases autorisées côté A2/A3 (pas d'exécuté inventé). */
export const A3_ALLOWED_PHASES = Object.freeze([
  "explanation",
  "estimation",
  "proposal",
  "blocked",
  "out_of_scope",
  "pending_confirmation",
]);

/** @type {Record<AmountConfidence, string>} */
export const CONFIDENCE_BADGES = Object.freeze({
  CONFIRMED: "Confirmé",
  ESTIMATE: "ESTIMATE",
  MISSING_INFORMATION: "Infos manquantes",
  ACCOUNTANT_REQUIRED: "Comptable requis",
  RULE_CONFLICT: "Conflit à vérifier",
});

const MONEY_CANDIDATE_RE =
  /(\d{1,3}(?:[.\s\u00a0\u202f]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(€|euros?|eur\b)/gi;

/**
 * @param {number} a
 * @param {number} b
 * @param {number} [tol]
 */
function nearlyEqual(a, b, tol = 0.02) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= tol;
}

/**
 * @param {string} raw
 */
export function normalizeMoneyToken(raw) {
  const m = String(raw).match(
    /(\d{1,3}(?:[.\s\u00a0\u202f]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/
  );
  if (!m) return null;
  return parseAmount(m[1]);
}

/**
 * @param {string} draftText
 * @returns {{ raw: string, value: number, index: number }[]}
 */
export function extractMoneyCandidates(draftText) {
  /** @type {{ raw: string, value: number, index: number }[]} */
  const out = [];
  const text = String(draftText || "");
  let m;
  MONEY_CANDIDATE_RE.lastIndex = 0;
  while ((m = MONEY_CANDIDATE_RE.exec(text))) {
    const value = normalizeMoneyToken(m[1]);
    if (value == null || !Number.isFinite(value)) continue;
    out.push({ raw: m[0], value, index: m.index });
  }
  return out;
}

/**
 * @param {AmountConfidence | string | null | undefined} confidence
 */
export function displayBadgeFor(confidence) {
  const c = /** @type {AmountConfidence} */ (confidence || "ESTIMATE");
  return CONFIDENCE_BADGES[c] || CONFIDENCE_BADGES.ESTIMATE;
}

/**
 * Refuse une phase executed_verified inventée (A3 / G-A3-07).
 * @param {ActionPhase | string | null | undefined} phase
 * @param {{ verified?: boolean }} [opts]
 * @returns {{ ok: true, phase: ActionPhase } | { ok: false, phase: "blocked", reason: string }}
 */
export function assertHonestPhase(phase, opts = {}) {
  const p = /** @type {ActionPhase} */ (phase || "explanation");
  if (p === "executed_verified" && !opts.verified) {
    return { ok: false, phase: "blocked", reason: "EXECUTED_VERIFIED_WITHOUT_CONFIRM" };
  }
  if (!A3_ALLOWED_PHASES.includes(p) && p !== "executed_verified") {
    return { ok: false, phase: "blocked", reason: "PHASE_NOT_ALLOWED" };
  }
  return { ok: true, phase: p };
}

/**
 * Construit des engineRuns à partir d'un résultat moteur existant (traceId).
 * @param {{
 *   traceId?: string,
 *   confidence?: { status?: string },
 *   result?: Record<string, any>,
 *   calculation?: { label: string, value: any }[],
 * }} engineResult
 * @param {string} [fallbackId]
 */
export function engineRunsFromResult(engineResult, fallbackId = "run-unknown") {
  if (!engineResult) return [];
  const engineRunId = engineResult.traceId || fallbackId;
  const confidence = /** @type {AmountConfidence} */ (
    engineResult.confidence?.status && engineResult.confidence.status in STATUS
      ? engineResult.confidence.status
      : "ESTIMATE"
  );
  /** @type {{ key: string, value: number, currency: "EUR", confidence: AmountConfidence }[]} */
  const amounts = [];
  /** @type {Record<string, string>} */
  const labels = {};

  const pushNum = (key, value, label) => {
    if (typeof value !== "number" || !Number.isFinite(value)) return;
    amounts.push({ key, value, currency: "EUR", confidence });
    labels[key] = label || key;
  };

  const r = engineResult.result || {};
  pushNum("provision", r.provision, "Provision impôts");
  pushNum("impot", r.impot ?? r.incomeTax, "Impôt");
  pushNum("incomeTax", r.incomeTax, "Impôt sur le revenu");
  pushNum("impots", r.impots, "Impôts");
  pushNum("cotisations", r.cotisations ?? r.cotis ?? r.socialContributions, "Cotisations");
  pushNum("socialContributions", r.socialContributions, "Cotisations sociales");
  pushNum("cotis", r.cotis, "Cotisations");
  pushNum("tva", r.tva ?? r.vat, "TVA");
  pushNum("vat", r.vat, "TVA");
  pushNum("ht", r.ht, "Hors TVA");
  pushNum("ttc", r.ttc, "TVAC");
  pushNum("aToi", r.aToi, "Net à toi");
  pushNum("netDisponible", r.netDisponible, "Net disponible");
  pushNum("revenue", r.revenue, "Chiffre d'affaires");
  pushNum("expenses", r.expenses, "Dépenses");
  pushNum("profit", r.profit, "Bénéfice");
  pushNum("monthly", r.monthly, "Provision mensuelle");
  pushNum("accountingImpact", r.accountingImpact, "Impact comptable");
  pushNum("vatImpact", r.vatImpact, "Impact TVA");
  pushNum("cashImpact", r.cashImpact, "Impact trésorerie");
  pushNum("deductibleAmount", r.deductibleAmount, "Montant déductible");
  pushNum("vatRecoverable", r.vatRecoverable, "TVA récupérable");
  pushNum("taxSaving", r.taxSaving, "Économie d'impôt");
  pushNum("deductibleVat", r.deductibleVat, "TVA récupérable");
  pushNum("resultImpact", r.resultImpact, "Impact résultat");
  pushNum("taxImpact", r.taxImpact, "Impact impôt");
  if (r.depreciation && typeof r.depreciation.annual === "number") {
    pushNum("depreciation.annual", r.depreciation.annual, "Amortissement annuel");
  }
  if (r.reserves) {
    pushNum("reserves.tva", r.reserves.tva, "Réserve TVA");
    pushNum("reserves.cotis", r.reserves.cotis, "Réserve cotisations");
    pushNum("reserves.impots", r.reserves.impots, "Réserve impôts");
    pushNum("reserves.total", r.reserves.total, "Réserves totales");
  }

  for (const step of engineResult.calculation || []) {
    if (typeof step.value === "number" && Number.isFinite(step.value)) {
      const key = `step:${step.label}`;
      if (!amounts.some((a) => a.key === key)) {
        pushNum(key, step.value, step.label);
      }
    }
  }

  return [{ engineRunId, amounts, labels, confidence }];
}

/**
 * @param {{
 *   draftText: string,
 *   engineRuns?: {
 *     engineRunId: string,
 *     amounts: { key: string, value: number, currency?: string, confidence: AmountConfidence | string }[],
 *     labels?: Record<string, string>,
 *   }[],
 *   phase?: ActionPhase | string,
 *   verifiedExecution?: boolean,
 * }} input
 */
export function bindAmounts(input) {
  const draftText = String(input.draftText || "");
  const engineRuns = input.engineRuns || [];
  const phaseCheck = assertHonestPhase(input.phase, { verified: !!input.verifiedExecution });
  const phase = phaseCheck.ok ? phaseCheck.phase : phaseCheck.phase;

  /** @type {{ engineRunId: string, key: string, value: number, confidence: string, displayBadge: string }[]} */
  const boundAmounts = [];
  /** @type {string[]} */
  const rejectedOrphans = [];
  /** @type {string[]} */
  const sanitizerFlags = [];

  if (!phaseCheck.ok) {
    sanitizerFlags.push(/** @type {{ reason: string }} */ (phaseCheck).reason);
  }

  /** Flat list of bindable amounts */
  const catalog = [];
  for (const run of engineRuns) {
    for (const amt of run.amounts || []) {
      catalog.push({
        engineRunId: run.engineRunId,
        key: amt.key,
        value: amt.value,
        confidence: amt.confidence || "ESTIMATE",
      });
    }
  }

  const candidates = extractMoneyCandidates(draftText);
  /** Indices already consumed in catalog (prefer unique binding). */
  const used = new Set();

  let safeText = draftText;
  // Replace from end to preserve indices
  const ordered = [...candidates].sort((a, b) => b.index - a.index);
  for (const cand of ordered) {
    let matchIdx = -1;
    for (let i = 0; i < catalog.length; i++) {
      if (used.has(i)) continue;
      if (nearlyEqual(catalog[i].value, cand.value)) {
        matchIdx = i;
        break;
      }
    }
    if (matchIdx < 0) {
      // Second pass: allow re-use of same engine amount (same figure repeated in text)
      for (let i = 0; i < catalog.length; i++) {
        if (nearlyEqual(catalog[i].value, cand.value)) {
          matchIdx = i;
          break;
        }
      }
    }
    if (matchIdx < 0) {
      rejectedOrphans.push(cand.raw.trim());
      safeText =
        safeText.slice(0, cand.index) + "montant indisponible" + safeText.slice(cand.index + cand.raw.length);
      continue;
    }
    used.add(matchIdx);
    const hit = catalog[matchIdx];
    const badge = displayBadgeFor(hit.confidence);
    boundAmounts.unshift({
      engineRunId: hit.engineRunId,
      key: hit.key,
      value: hit.value,
      confidence: String(hit.confidence),
      displayBadge: badge,
    });
    // Inject visible ESTIMATE badge after the amount token when confidence is ESTIMATE (and siblings)
    if (hit.confidence !== "CONFIRMED") {
      const inject = `${cand.raw} [${badge}]`;
      safeText = safeText.slice(0, cand.index) + inject + safeText.slice(cand.index + cand.raw.length);
    }
  }

  if (containsForbidden(safeText) || /sourceInternal|syllabus|\.pdf\b/i.test(safeText)) {
    if (/syllabus|\.pdf\b|chapitre/i.test(safeText)) sanitizerFlags.push("SYLLABUS_LEAK");
    if (/\b(IPP|VAT|ACC|EXP|INV|TAX|ADV)_[A-Z0-9_]+\b/.test(safeText)) sanitizerFlags.push("KB_ID_LEAK");
    if (/\b(CONFLICT|ANOMALY)_[A-Z0-9_]+\b/.test(safeText)) sanitizerFlags.push("CONFLICT_ID_LEAK");
    if (/sourceInternal/i.test(safeText)) sanitizerFlags.push("SOURCE_INTERNAL_LEAK");
  }

  const beforeSanitize = safeText;
  safeText = sanitize(safeText);
  if (safeText !== beforeSanitize && !sanitizerFlags.length) {
    sanitizerFlags.push("SANITIZED");
  }

  return {
    safeText,
    boundAmounts,
    rejectedOrphans,
    sanitizerFlags,
    phase,
    phaseRejected: !phaseCheck.ok,
  };
}
