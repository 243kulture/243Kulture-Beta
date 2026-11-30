// @ts-check
/**
 * resolveChart(version?) — runtime multi-version chart accessor.
 * Active default = PCMN_ITAA_ENT_2021_V1 (tip GO 2026-11-26). SIMPLIFIE remains registered retired.
 * Stamp chart_version_id on NEW drafts only — never rewrite historical accounts.
 */
import {
  CATEGORY_ACCOUNT_MAP as SIMPLIFIE_CATEGORY_MAP,
  DEFAULT_PLAN_CODES as SIMPLIFIE_PLAN,
  PCMN_ACCOUNTS as SIMPLIFIE_ACCOUNTS,
  PCMN_SOURCE as SIMPLIFIE_SOURCE,
  findAccount as findSimplifieAccount,
  labelForAccount as labelSimplifie,
  listCatalogAccounts as listSimplifie,
  mapCategoryToAccount as mapSimplifieCategory,
  searchAccounts as searchSimplifie,
  enrichJournalLine as enrichSimplifie,
} from "./simplifiedCatalog.js";
import {
  ITAA_ACCOUNTS,
  ITAA_CATEGORY_ACCOUNT_MAP,
  ITAA_DEFAULT_PLAN_CODES,
  ITAA_SOURCE,
  SIMPLIFIE_TO_ITAA_MAPS,
  ACCOUNTANT_GATE_IDS,
} from "./itaaCatalog.js";
import {
  getActiveChartMeta,
  getChartMeta,
  listChartVersions,
  ACTIVE_CHART_DEFAULT,
  ITAA_CHART_ID,
  SIMPLIFIE_CHART_ID,
} from "./chartVersions.js";
import { vatAccountsActive } from "./simplifiedCatalog.js";

/**
 * @typedef {{
 *   versionId: string,
 *   meta: import("./chartVersions.js").ChartVersionMeta,
 *   accounts: any[],
 *   categoryMap: Record<string, any>,
 *   planCodes: Record<string, string|null>,
 *   allowlist: string[],
 *   subdivision61: string,
 * }} ResolvedChart
 */

/** @param {string} [versionId] */
export function resolveChart(versionId) {
  const meta = getChartMeta(versionId) || getActiveChartMeta();
  const id = meta.id;

  if (id === ITAA_CHART_ID) {
    return buildItaaResolved(meta);
  }
  return buildSimplifieResolved(meta);
}

/** @param {import("./chartVersions.js").ChartVersionMeta} meta */
function buildSimplifieResolved(meta) {
  const accounts = SIMPLIFIE_ACCOUNTS.map((a) => ({ ...a }));
  const allowlist = buildAllowlist(accounts, SIMPLIFIE_PLAN);
  return /** @type {ResolvedChart} */ ({
    versionId: meta.id,
    meta,
    accounts,
    categoryMap: { ...SIMPLIFIE_CATEGORY_MAP },
    planCodes: { ...SIMPLIFIE_PLAN },
    allowlist,
    subdivision61: meta.subdivision61,
  });
}

/** @param {import("./chartVersions.js").ChartVersionMeta} meta */
function buildItaaResolved(meta) {
  const accounts = ITAA_ACCOUNTS.map((a) => ({ ...a }));
  const allowlist = buildAllowlist(accounts, ITAA_DEFAULT_PLAN_CODES);
  return /** @type {ResolvedChart} */ ({
    versionId: meta.id,
    meta,
    accounts,
    categoryMap: { ...ITAA_CATEGORY_ACCOUNT_MAP },
    planCodes: { ...ITAA_DEFAULT_PLAN_CODES },
    allowlist,
    subdivision61: meta.subdivision61 || "nature",
  });
}

/**
 * @param {any[]} accounts
 * @param {Record<string, string|null|undefined>} plan
 */
function buildAllowlist(accounts, plan) {
  const set = new Set();
  for (const a of accounts) {
    if (a.code) set.add(String(a.code));
    // Prefix wildcards for G8 (legacy tip: 61x, 2x)
    if (/^\d$/.test(a.code) || a.code.length === 1) set.add(`${a.code}x`);
  }
  for (const v of Object.values(plan)) {
    if (v) set.add(String(v));
  }
  // Common tip wildcards always accepted for class roots
  set.add("2");
  set.add("2x");
  set.add("61");
  set.add("61x");
  return Object.freeze([...set]);
}

/** G8 allowlist from active chart (or explicit version). */
export function allowedAccountsForChart(versionId) {
  return resolveChart(versionId).allowlist;
}

/**
 * Map category → account for a chart version.
 * Reclass / A2–A11 → never invent: returns gate payload.
 * @param {string} category
 * @param {{ treatment?: string, versionId?: string }} [opts]
 */
export function mapCategoryToAccountVersioned(category, opts = {}) {
  const chart = resolveChart(opts.versionId);
  const key = category || "autre";

  if (chart.versionId === SIMPLIFIE_CHART_ID || chart.versionId === SIMPLIFIE_SOURCE.id) {
    return {
      account: mapSimplifieCategory(key, { treatment: opts.treatment }),
      gate: null,
      mapKind: "simplifie",
      chartVersionId: chart.versionId,
      status: "OK",
    };
  }

  const map = chart.categoryMap[key] || chart.categoryMap.autre;
  if (key === "prive") {
    return { account: null, gate: null, mapKind: "none", chartVersionId: chart.versionId, status: "EXCLUDED" };
  }

  if (map.gateId || map.mapKind === "reclass" || map.mapKind === "none") {
    if (map.gateId && ACCOUNTANT_GATE_IDS.includes(map.gateId)) {
      return {
        account: null,
        gate: {
          code: "ACCOUNTANT_REQUIRED",
          gateId: map.gateId,
          proposed: map.proposed || null,
          note: map.note || "Validation comptable humaine requise — ne pas inventer de compte.",
        },
        mapKind: map.mapKind,
        chartVersionId: chart.versionId,
        status: "ACCOUNTANT_REQUIRED",
      };
    }
    if (!map.charge && !map.asset) {
      return {
        account: null,
        gate: {
          code: "MISSING",
          gateId: map.gateId || null,
          proposed: map.proposed || null,
          note: map.note || "Mapping manquant — validation humaine.",
        },
        mapKind: map.mapKind || "none",
        chartVersionId: chart.versionId,
        status: "MISSING",
      };
    }
  }

  const account =
    opts.treatment === "investissement"
      ? map.asset || chart.planCodes.fixedAsset
      : map.charge || chart.planCodes.services;

  return {
    account,
    gate: null,
    mapKind: map.mapKind || "exact",
    chartVersionId: chart.versionId,
    status: "OK",
  };
}

/**
 * Cross-version account map (SIMPLIFIE → ITAA). Historical lines stay unchanged;
 * this is read-only enrichment.
 * @param {string} fromCode
 * @param {string} [fromVersion]
 * @param {string} [toVersion]
 */
export function mapAccountAcrossVersions(fromCode, fromVersion = SIMPLIFIE_CHART_ID, toVersion = ITAA_CHART_ID) {
  if (fromVersion === toVersion) {
    return { fromCode, toCode: fromCode, kind: "exact", gate: null };
  }
  if (fromVersion === SIMPLIFIE_CHART_ID && toVersion === ITAA_CHART_ID) {
    const hit = SIMPLIFIE_TO_ITAA_MAPS.find((m) => m.from === String(fromCode));
    if (!hit) {
      return {
        fromCode,
        toCode: null,
        kind: "none",
        gate: { code: "MISSING", note: "Pas de map CSV — ne pas inventer." },
      };
    }
    if (hit.kind === "reclass" || hit.gateId) {
      return {
        fromCode,
        toCode: null,
        kind: hit.kind,
        proposed: hit.proposed || hit.to,
        gate: {
          code: "ACCOUNTANT_REQUIRED",
          gateId: hit.gateId || null,
          note: hit.note || "Reclass — validation humaine.",
        },
      };
    }
    return { fromCode, toCode: hit.to, kind: hit.kind, gate: null };
  }
  return {
    fromCode,
    toCode: null,
    kind: "none",
    gate: { code: "MISSING", note: "Sens de map non supporté." },
  };
}

/**
 * Stamp fields for NEW draft journal lines only.
 * @param {object} line
 * @param {{ versionId?: string, pcmnSource?: string }} [opts]
 */
export function stampDraftLine(line, opts = {}) {
  const chart = resolveChart(opts.versionId);
  return {
    ...line,
    chart_version_id: chart.versionId,
    pcmn_source: opts.pcmnSource || chart.meta.id,
    status: line.status || "DRAFT",
  };
}

/** @param {string} code @param {string} [versionId] */
export function findAccountInChart(code, versionId) {
  const chart = resolveChart(versionId);
  return chart.accounts.find((a) => a.code === String(code || "")) || null;
}

/** @param {string} code @param {string} [versionId] */
export function labelForAccountVersioned(code, versionId) {
  const hit = findAccountInChart(code, versionId);
  if (hit) return hit.label;
  const chartId = versionId || getActiveChartMeta().id;
  if (chartId === SIMPLIFIE_CHART_ID) return labelSimplifie(code);
  if (/^2/.test(String(code))) return "Immobilisations (classe 2)";
  if (/^61/.test(String(code))) return "Services et biens divers";
  return `Compte ${code}`;
}

/**
 * Search accounts in a chart version (engine-only).
 * @param {{ query?: string, versionId?: string, vatActive?: boolean, simplifiedOnly?: boolean, limit?: number }} opts
 */
export function searchAccountsVersioned(opts = {}) {
  const chart = resolveChart(opts.versionId);
  if (chart.versionId === SIMPLIFIE_CHART_ID) {
    return { ...searchSimplifie(opts), chartVersionId: chart.versionId };
  }
  const q = String(opts.query || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const limit = opts.limit ?? 50;
  const simplifiedOnly = opts.simplifiedOnly !== false;
  const vatActive = opts.vatActive !== false;
  let pool = chart.accounts.filter((a) => {
    if (simplifiedOnly && a.simplified === false) return false;
    if (a.vatRelated && !vatActive) return false;
    return true;
  });
  /** @type {any[]} */
  const results = [];
  for (const a of pool) {
    if (!q) {
      results.push({ ...a, matchOn: null });
    } else {
      const code = a.code.toLowerCase();
      const label = a.label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      let matchOn = null;
      if (code.startsWith(q) || code.includes(q)) matchOn = "number";
      else if (label.includes(q)) matchOn = "title";
      if (!matchOn) continue;
      results.push({ ...a, matchOn });
    }
    if (results.length >= limit) break;
  }
  return {
    query: opts.query || "",
    match: results.length ? (q ? "hit" : "none") : "empty",
    clientFacing: false,
    printable: false,
    exposure: "engine_only",
    chartVersionId: chart.versionId,
    subdivision61: chart.subdivision61,
    results,
  };
}

/**
 * Enrich journal line with version-aware label + stamp (NEW drafts).
 * @param {object} line
 * @param {{ versionId?: string, stamp?: boolean }} [opts]
 */
export function enrichJournalLineVersioned(line, opts = {}) {
  const versionId = opts.versionId;
  const base = {
    ...line,
    accountLabel: labelForAccountVersioned(line.account, versionId),
    pcmnClass: findAccountInChart(line.account, versionId)?.class ?? null,
    vatRelated: !!findAccountInChart(line.account, versionId)?.vatRelated,
    status: line.status || "DRAFT",
  };
  if (opts.stamp !== false) return stampDraftLine(base, { versionId });
  return base;
}

export {
  listChartVersions,
  getActiveChartMeta,
  getChartMeta,
  ACTIVE_CHART_DEFAULT,
  ITAA_CHART_ID,
  SIMPLIFIE_CHART_ID,
  vatAccountsActive,
  listSimplifie,
  findSimplifieAccount,
  enrichSimplifie,
};
