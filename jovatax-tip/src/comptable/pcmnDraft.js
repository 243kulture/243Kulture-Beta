// @ts-check
/**
 * API interne Cabinet / moteur — catalogue PCMN + ledger DRAFT.
 * Pas d’UI navigateur du plan, pas d’export PDF/imprimable client.
 */
import {
  listCatalogAccounts,
  PCMN_SOURCE,
  resolvePlanMapping,
  searchAccounts,
} from "../engine/pcmn/simplifiedCatalog.js";
import {
  resolveChart,
  searchAccountsVersioned,
  listChartVersions,
  ACTIVE_CHART_DEFAULT,
} from "../engine/pcmn/resolveChart.js";
import { buildVatAccountContext } from "../engine/pcmn/vatContext.js";
import { prepareDraftLedgerFromWorkspace } from "../engine/engines/ledger.js";
import { ledgerStatusLabel, showPcmnInternalCodes } from "../legal/legalDevChrome.js";

/**
 * Snapshot mapping PCMN pour un dossier (API moteur / comptable — pas UI client).
 * @param {{
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   hasVatNumber?: boolean,
 *   profile?: Record<string, any>,
 * }} [dossier]
 */
export function cabinetPcmnCatalog(dossier = {}) {
  const vatCtx = buildVatAccountContext(dossier);
  const plan = resolvePlanMapping(vatCtx);
  const accounts = listCatalogAccounts({
    vatActive: vatCtx.vatAccountsActive,
    simplifiedOnly: true,
  }).map((a) => ({
    code: a.code,
    label: a.label,
    class: a.class,
    statusLabel: ledgerStatusLabel(a.status),
    showCode: showPcmnInternalCodes(),
    active: a.active,
  }));
  return {
    status: "DRAFT",
    pcmnSource: PCMN_SOURCE.id,
    title: PCMN_SOURCE.title,
    honesty: PCMN_SOURCE.honesty,
    exposure: "engine_only",
    clientFacing: false,
    printable: false,
    vatAccountsActive: vatCtx.vatAccountsActive,
    vatHonesty: vatCtx.honesty,
    plan,
    accounts,
    postingId: null,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
  };
}

/**
 * Recherche interne numéro | libellé pour mapping engine/comptable.
 * @param {{
 *   query?: string,
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   hasVatNumber?: boolean,
 *   profile?: Record<string, any>,
 *   limit?: number,
 * }} input
 */
export function cabinetSearchPcmnAccounts(input = {}) {
  const vatCtx = buildVatAccountContext(input);
  const versionId = input.chartVersionId || ACTIVE_CHART_DEFAULT;
  const found = searchAccountsVersioned({
    query: input.query,
    versionId,
    vatActive: vatCtx.vatAccountsActive,
    simplifiedOnly: true,
    limit: input.limit,
  });
  return {
    ...found,
    status: "DRAFT",
    pcmnSource: versionId,
    vatAccountsActive: vatCtx.vatAccountsActive,
    showInternalCodes: showPcmnInternalCodes(),
    clientFacing: false,
    printable: false,
    exposure: "engine_only",
  };
}

/**
 * Engine-only chart versions listing (no client PDF dump).
 */
export function cabinetListChartVersions() {
  return {
    status: "DRAFT",
    exposure: "engine_only",
    clientFacing: false,
    printable: false,
    versions: listChartVersions(),
    active: resolveChart().versionId,
  };
}

/**
 * Prépare grand livre DRAFT (mémoire) — API mapping, pas écran plan imprimable.
 * @param {{
 *   invoices?: any[],
 *   expenses?: any[],
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   hasVatNumber?: boolean,
 *   profile?: Record<string, any>,
 * }} input
 */
export function cabinetDraftLedgerView(input = {}) {
  const prep = prepareDraftLedgerFromWorkspace(input);
  const ledger = prep.result?.ledger;
  const catalog = cabinetPcmnCatalog(input);
  return {
    status: "DRAFT",
    statusLabel: ledgerStatusLabel("DRAFT"),
    pcmnSource: PCMN_SOURCE.id,
    honesty: "Brouillon mapping Cabinet — écritures non comptabilisées ; plan non exposé au client.",
    exposure: "engine_only",
    clientFacing: false,
    printable: false,
    vatAccountsActive: catalog.vatAccountsActive,
    catalog,
    ledger,
    journals: prep.result?.journals || null,
    accountingResult: prep.result?.accountingResult || null,
    postingId: null,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
    showInternalCodes: showPcmnInternalCodes(),
  };
}
