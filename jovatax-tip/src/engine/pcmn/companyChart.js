// @ts-check
/**
 * Per-company personalized chart (Premium+ = catalog `standard_plus` 29 € Plus).
 * Custom children (e.g. 2401) are company-local — NOT official ITAA codes.
 * Soft-disable only; no hard delete if journals reference the account.
 * In-memory store for tip; SQL migration additive (C6) for persistence.
 */
import { PLAN_CATALOG } from "../../billing/planCatalog.js";
import {
  assertCatalogFeature,
  FEATURE_ALIAS_TO_CATALOG,
} from "../../billing/featureAccess.js";
import { resolveChart, findAccountInChart, ACTIVE_CHART_DEFAULT } from "./resolveChart.js";

/**
 * Custom company chart → EXISTING catalog permission `reports_basic` (Plus 29 €).
 * Alias kept for call sites; never invents a new FEATURE_MIN_PLAN key.
 */
export const CUSTOM_CHART_FEATURE_ALIAS = "company_custom_chart";
export const CUSTOM_CHART_CATALOG_FEATURE = FEATURE_ALIAS_TO_CATALOG.company_custom_chart; // reports_basic
export const CUSTOM_CHART_MIN_PLAN = "standard_plus";
export const CUSTOM_CHART_PLAN_PRICE_EUR = PLAN_CATALOG.standard_plus.prix; // 29 — unchanged

/** @typedef {{
 *   companyId: string,
 *   code: string,
 *   label: string,
 *   parentCode: string,
 *   baseChartVersionId: string,
 *   kind?: string,
 *   enabled: boolean,
 *   createdAt: string,
 *   updatedAt: string,
 *   journalRefCount: number,
 * }} CompanyAccount
 */

/** @typedef {{
 *   at: string,
 *   companyId: string,
 *   action: string,
 *   code?: string,
 *   detail?: string,
 *   actor?: string,
 * }} ChartAuditEntry
 */

/** @type {Map<string, Map<string, CompanyAccount>>} companyId → code → account */
const STORE = new Map();
/** @type {ChartAuditEntry[]} */
const AUDIT = [];

function nowIso() {
  return new Date().toISOString();
}

function audit(entry) {
  AUDIT.push({ at: nowIso(), ...entry });
}

/**
 * @param {string | null | undefined} plan
 * @param {{ profileRow?: any, serverPlan?: any }} [ctx]
 */
export function canUseCompanyCustomChart(plan, ctx = {}) {
  return assertCatalogFeature(CUSTOM_CHART_FEATURE_ALIAS, {
    plan,
    profileRow: ctx.profileRow,
    serverPlan: ctx.serverPlan,
  }).ok;
}

/**
 * @param {{ plan?: string, profileRow?: any, serverPlan?: any }} ctx
 */
function gateCustomChart(ctx) {
  return assertCatalogFeature(CUSTOM_CHART_FEATURE_ALIAS, ctx);
}

/**
 * @param {string} companyId
 * @returns {Map<string, CompanyAccount>}
 */
function companyMap(companyId) {
  const id = String(companyId || "");
  if (!STORE.has(id)) STORE.set(id, new Map());
  return /** @type {Map<string, CompanyAccount>} */ (STORE.get(id));
}

/**
 * Add custom child account (e.g. 2401 under 240). Not official ITAA.
 * @param {{
 *   companyId: string,
 *   code: string,
 *   label: string,
 *   parentCode: string,
 *   plan?: string,
 *   baseChartVersionId?: string,
 *   actor?: string,
 * }} input
 */
export function addCompanyAccount(input) {
  const gate = gateCustomChart(input);
  if (!gate.ok) {
    return {
      ok: false,
      reason: gate.reason,
      message: gate.message,
      minPlan: gate.minPlan,
      minPrice: gate.minPrice,
      catalogFeature: gate.catalogFeature,
    };
  }
  const companyId = String(input.companyId || "").trim();
  const code = String(input.code || "").trim();
  const parentCode = String(input.parentCode || "").trim();
  const label = String(input.label || "").trim();
  if (!companyId || !code || !parentCode || !label) {
    return { ok: false, reason: "INVALID_INPUT", message: "companyId, code, parentCode, label requis." };
  }
  if (!/^\d{3,6}$/.test(code)) {
    return { ok: false, reason: "INVALID_CODE", message: "Code custom : 3–6 chiffres." };
  }
  const baseVersion = input.baseChartVersionId || ACTIVE_CHART_DEFAULT;
  const parent = findAccountInChart(parentCode, baseVersion);
  if (!parent) {
    // Parent may itself be a custom account
    const existingParent = companyMap(companyId).get(parentCode);
    if (!existingParent || !existingParent.enabled) {
      return { ok: false, reason: "PARENT_MISSING", message: `Parent ${parentCode} introuvable dans le chart de base ou custom.` };
    }
  }
  if (!code.startsWith(parentCode)) {
    return {
      ok: false,
      reason: "NOT_CHILD",
      message: `Code ${code} doit être enfant numérique de ${parentCode} (ex. 2401 sous 240).`,
    };
  }
  // Must not collide with official chart codes
  if (findAccountInChart(code, baseVersion)) {
    return {
      ok: false,
      reason: "OFFICIAL_COLLISION",
      message: `${code} existe déjà dans le référentiel officiel — créer un enfant distinct (ex. ${parentCode}1).`,
    };
  }
  const map = companyMap(companyId);
  const prev = map.get(code);
  if (prev && prev.enabled) {
    return { ok: false, reason: "ALREADY_EXISTS", message: `Compte ${code} déjà actif.` };
  }
  /** @type {CompanyAccount} */
  const acc = {
    companyId,
    code,
    label,
    parentCode,
    baseChartVersionId: baseVersion,
    kind: parent?.kind || "other",
    enabled: true,
    createdAt: prev?.createdAt || nowIso(),
    updatedAt: nowIso(),
    journalRefCount: prev?.journalRefCount || 0,
  };
  map.set(code, acc);
  audit({
    companyId,
    action: prev ? "reenable" : "create",
    code,
    detail: label,
    actor: input.actor || "system",
  });
  return {
    ok: true,
    account: acc,
    official: false,
    honesty: "Compte personnalisé société — pas un code ITAA officiel.",
  };
}

/**
 * Soft-disable. Hard delete refused if journals reference the account.
 * @param {{ companyId: string, code: string, plan?: string, actor?: string, forceHardDelete?: boolean }} input
 */
export function disableCompanyAccount(input) {
  const gate = gateCustomChart(input);
  if (!gate.ok) return { ok: false, reason: gate.reason, catalogFeature: gate.catalogFeature };
  const map = companyMap(input.companyId);
  const acc = map.get(String(input.code));
  if (!acc) return { ok: false, reason: "NOT_FOUND" };
  if (input.forceHardDelete) {
    if (acc.journalRefCount > 0) {
      return {
        ok: false,
        reason: "HAS_JOURNALS",
        message: "Suppression interdite : des écritures référencent ce compte. Soft-disable uniquement.",
        journalRefCount: acc.journalRefCount,
      };
    }
    map.delete(acc.code);
    audit({ companyId: input.companyId, action: "hard_delete", code: acc.code, actor: input.actor });
    return { ok: true, deleted: true };
  }
  acc.enabled = false;
  acc.updatedAt = nowIso();
  map.set(acc.code, acc);
  audit({ companyId: input.companyId, action: "soft_disable", code: acc.code, actor: input.actor });
  return { ok: true, account: acc };
}

/**
 * Increment journal ref (when a DRAFT line uses the custom code).
 * @param {string} companyId
 * @param {string} code
 */
export function touchCompanyAccountJournal(companyId, code) {
  const acc = companyMap(companyId).get(String(code));
  if (!acc) return false;
  acc.journalRefCount += 1;
  acc.updatedAt = nowIso();
  return true;
}

/**
 * @param {{ companyId: string, query?: string, includeDisabled?: boolean, plan?: string }} input
 */
export function searchCompanyAccounts(input) {
  const gate = gateCustomChart(input);
  if (!gate.ok) {
    // Downgrade: data retained in store; access gated (no wipe).
    return {
      ok: false,
      reason: gate.reason,
      results: [],
      dataRetained: true,
      catalogFeature: gate.catalogFeature,
    };
  }
  const q = String(input.query || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const all = [...companyMap(input.companyId).values()].filter(
    (a) => input.includeDisabled || a.enabled
  );
  const results = all.filter((a) => {
    if (!q) return true;
    return (
      a.code.includes(q) ||
      a.label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(q)
    );
  });
  return {
    ok: true,
    companyId: input.companyId,
    official: false,
    clientFacing: false,
    results,
  };
}

/**
 * Merge official chart + enabled custom children for a company (engine mapping).
 * @param {{ companyId: string, plan?: string, baseChartVersionId?: string }} input
 */
export function resolveCompanyChart(input) {
  const base = resolveChart(input.baseChartVersionId);
  const gate = gateCustomChart(input);
  const gated = gate.ok;
  // Downgrade keeps custom rows; unlocked=false means not injectable into allowlist.
  const stored = [...companyMap(input.companyId).values()];
  const custom = gated ? stored.filter((a) => a.enabled) : [];
  const allowlist = [...base.allowlist, ...custom.map((c) => c.code)];
  return {
    ...base,
    companyId: input.companyId,
    customAccounts: custom,
    storedCount: stored.length,
    dataRetained: stored.length > 0,
    allowlist: Object.freeze(allowlist),
    customChartUnlocked: gated,
    plan: gate.plan,
    catalogFeature: CUSTOM_CHART_CATALOG_FEATURE,
  };
}

/**
 * Export company custom accounts as JSON (not official ITAA dump).
 * @param {{ companyId: string, plan?: string }} input
 */
export function exportCompanyChartJson(input) {
  const gate = gateCustomChart(input);
  if (!gate.ok) return { ok: false, reason: gate.reason, dataRetained: true };
  const accounts = [...companyMap(input.companyId).values()];
  return {
    ok: true,
    format: "jovatax_company_chart_v1",
    companyId: input.companyId,
    exportedAt: nowIso(),
    honesty: "Comptes personnalisés société — pas un export du plan ITAA officiel.",
    clientFacing: false,
    printable: false,
    accounts,
  };
}

/**
 * Import JSON. Skips official collisions. Additive.
 * @param {{ companyId: string, plan?: string, payload: any, actor?: string }} input
 */
export function importCompanyChartJson(input) {
  const gate = gateCustomChart(input);
  if (!gate.ok) return { ok: false, reason: gate.reason, dataRetained: true };
  const payload = input.payload;
  if (!payload || payload.format !== "jovatax_company_chart_v1" || !Array.isArray(payload.accounts)) {
    return { ok: false, reason: "INVALID_FORMAT" };
  }
  const imported = [];
  const errors = [];
  for (const a of payload.accounts) {
    const res = addCompanyAccount({
      companyId: input.companyId,
      code: a.code,
      label: a.label,
      parentCode: a.parentCode,
      plan: input.plan,
      baseChartVersionId: a.baseChartVersionId,
      actor: input.actor || "import",
    });
    if (res.ok) imported.push(res.account);
    else errors.push({ code: a.code, reason: res.reason, message: res.message });
  }
  audit({
    companyId: input.companyId,
    action: "import",
    detail: `${imported.length} ok / ${errors.length} err`,
    actor: input.actor,
  });
  return { ok: true, imported, errors };
}

/** Downgrade keeps data — custom accounts remain stored, just gated off. */
export function listCompanyAuditLog(companyId, limit = 100) {
  return AUDIT.filter((e) => e.companyId === companyId).slice(-limit);
}

/** Test helper */
export function resetCompanyChartStore() {
  STORE.clear();
  AUDIT.length = 0;
}
