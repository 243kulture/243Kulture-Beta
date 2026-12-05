// @ts-check
/** PCMN engine corpus — not a client-facing chart browser. Multi-version + company chart. */
export {
  PCMN_SOURCE,
  PCMN_ACCOUNTS,
  CATEGORY_ACCOUNT_MAP,
  DEFAULT_PLAN_CODES,
  vatAccountsActive,
  findAccount,
  labelForAccount,
  mapCategoryToAccount,
  resolvePlanMapping,
  listCatalogAccounts,
  mappingsForAccount,
  searchAccounts,
  enrichJournalLine,
} from "./simplifiedCatalog.js";

export {
  CHART_SIMPLIFIE_V1,
  CHART_ITAA_ENT_2021_V1,
  getActiveChartMeta,
  getChartMeta,
  listChartVersions,
  setChartStatus,
  resetChartRegistry,
  ACTIVE_CHART_DEFAULT,
  ITAA_CHART_ID,
  SIMPLIFIE_CHART_ID,
} from "./chartVersions.js";

export {
  ITAA_ACCOUNTS,
  ITAA_CATEGORY_ACCOUNT_MAP,
  ITAA_DEFAULT_PLAN_CODES,
  ITAA_SOURCE,
  SIMPLIFIE_TO_ITAA_MAPS,
  ACCOUNTANT_GATE_IDS,
} from "./itaaCatalog.js";

export {
  resolveChart,
  allowedAccountsForChart,
  mapCategoryToAccountVersioned,
  mapAccountAcrossVersions,
  stampDraftLine,
  findAccountInChart,
  labelForAccountVersioned,
  searchAccountsVersioned,
  enrichJournalLineVersioned,
} from "./resolveChart.js";

export {
  CUSTOM_CHART_FEATURE_ALIAS,
  CUSTOM_CHART_CATALOG_FEATURE,
  CUSTOM_CHART_MIN_PLAN,
  CUSTOM_CHART_PLAN_PRICE_EUR,
  canUseCompanyCustomChart,
  addCompanyAccount,
  disableCompanyAccount,
  touchCompanyAccountJournal,
  searchCompanyAccounts,
  resolveCompanyChart,
  exportCompanyChartJson,
  importCompanyChartJson,
  listCompanyAuditLog,
  resetCompanyChartStore,
} from "./companyChart.js";
