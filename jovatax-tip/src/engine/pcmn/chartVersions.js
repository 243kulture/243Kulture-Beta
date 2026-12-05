// @ts-check
/**
 * Multi-version PCMN registry — additive only.
 * Tip GO 2026-11-26: PCMN_ITAA_ENT_2021_V1 = active; SIMPLIFIE present retired (non-active).
 * Engine-only · never client-facing · never printable · no ASBL in V1 · no history rewrite.
 */

/** @typedef {"draft"|"active"|"retired"} ChartStatus */
/** @typedef {"nature"|"destination"|"informal"|"n/a"} Subdivision61 */

/**
 * @typedef {Object} ChartVersionMeta
 * @property {string} id
 * @property {string} title
 * @property {string} sourcePdf
 * @property {"entreprises"|"asbl_fondations"|"other"} entityScope
 * @property {ChartStatus} status
 * @property {"engine_only"} exposure
 * @property {false} clientFacing
 * @property {false} printable
 * @property {Subdivision61} subdivision61
 * @property {string} honesty
 */

/** @type {Readonly<ChartVersionMeta>} */
export const CHART_SIMPLIFIE_V1 = Object.freeze({
  id: "PCMN_BE_SIMPLIFIE_V1",
  title: "Plan comptable minimum normalisé — extrait simplifié",
  sourcePdf: "jovatax-pcmn-source-plan_comptable51.pdf",
  entityScope: "entreprises",
  status: "retired",
  exposure: "engine_only",
  clientFacing: false,
  printable: false,
  subdivision61: "informal",
  honesty:
    "Catalogue PCMN moteur (interne) pour mappings DRAFT — non exposé au client, non imprimable, non opposable ; validation comptable humaine requise. Tip: non-active (retired) après switch ITAA.",
});

/** @type {Readonly<ChartVersionMeta>} */
export const CHART_ITAA_ENT_2021_V1 = Object.freeze({
  id: "PCMN_ITAA_ENT_2021_V1",
  title: "Plan comptable ITAA entreprises 2021 (engine corpus)",
  sourcePdf: "Plan-comptable-ITAA11.pdf",
  entityScope: "entreprises",
  status: "active",
  exposure: "engine_only",
  clientFacing: false,
  printable: false,
  subdivision61: "nature",
  honesty:
    "Corpus ITAA © 2021 — usage engine-only uniquement. Pas de redistribution PDF ni export client. Subdivision 61 = nature (GO). Maps reclass A2–A11 = ACCOUNTANT_REQUIRED jusqu'à validation humaine. Tip: chart actif (switch GO 2026-11-26).",
});

/** Runtime registry (mutable status for dual-run / switch — no deletes). */
/** @type {Map<string, ChartVersionMeta>} */
const REGISTRY = new Map([
  [CHART_SIMPLIFIE_V1.id, { ...CHART_SIMPLIFIE_V1 }],
  [CHART_ITAA_ENT_2021_V1.id, { ...CHART_ITAA_ENT_2021_V1 }],
]);

/** @returns {ChartVersionMeta} */
export function getActiveChartMeta() {
  for (const v of REGISTRY.values()) {
    if (v.status === "active") return v;
  }
  return REGISTRY.get(CHART_ITAA_ENT_2021_V1.id) || CHART_ITAA_ENT_2021_V1;
}

/** @param {string} [versionId] */
export function getChartMeta(versionId) {
  if (!versionId) return getActiveChartMeta();
  return REGISTRY.get(versionId) || null;
}

/** @returns {ChartVersionMeta[]} */
export function listChartVersions() {
  return [...REGISTRY.values()].map((v) => ({ ...v }));
}

/**
 * Status updates only (draft→active→retired). Never deletes a version.
 * @param {string} versionId
 * @param {ChartStatus} status
 */
export function setChartStatus(versionId, status) {
  const cur = REGISTRY.get(versionId);
  if (!cur) return { ok: false, reason: "UNKNOWN_CHART_VERSION" };
  if (!["draft", "active", "retired"].includes(status)) {
    return { ok: false, reason: "INVALID_STATUS" };
  }
  if (status === "active") {
    for (const [id, v] of REGISTRY) {
      if (v.status === "active" && id !== versionId) {
        REGISTRY.set(id, { ...v, status: "retired" });
      }
    }
  }
  REGISTRY.set(versionId, { ...cur, status });
  return { ok: true, version: REGISTRY.get(versionId) };
}

/** Reset registry to tip defaults (tests). */
export function resetChartRegistry() {
  REGISTRY.clear();
  REGISTRY.set(CHART_SIMPLIFIE_V1.id, { ...CHART_SIMPLIFIE_V1 });
  REGISTRY.set(CHART_ITAA_ENT_2021_V1.id, { ...CHART_ITAA_ENT_2021_V1 });
}

export const SIMPLIFIE_CHART_ID = CHART_SIMPLIFIE_V1.id;
export const ITAA_CHART_ID = CHART_ITAA_ENT_2021_V1.id;
/** Tip active default after ITAA switch GO — SIMPLIFIE remains registered retired. */
export const ACTIVE_CHART_DEFAULT = ITAA_CHART_ID;
