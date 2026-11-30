// @ts-check
import { IPP_RULES } from "./ipp.js";
import { IPP_REFORM_RULES } from "./ippReform.js";
import { ISOC_RULES } from "./isoc.js";
import { VAT_RULES } from "./vat.js";
import { VAT_RETURN_RULES, VAT_OPERATION_RULES } from "./vat-return.js";
import { ACCOUNTING_RULES } from "./accounting.js";
import { EXPENSE_RULES, INVOICE_RULES, TAX_RULES, ADVISOR_RULES } from "./expense-invoice-tax.js";
import { PLATFORM_RENTAL_RULES, PLATFORM_RENTAL_SOURCE } from "./platformRental.js";
import { REGIONAL_TOURISM_RULES, REGIONAL_TOURISM_SOURCE } from "./regionalTourism.js";
import { PENSION_GUIDANCE_RULES, PENSION_GUIDANCE_SOURCE } from "./pensionGuidance.js";
import { FOREIGN_INCOME_RULES, FOREIGN_INCOME_SOURCE } from "./foreignIncomeGuidance.js";
import { CADASTRAL_RULES, CADASTRAL_SOURCE } from "./cadastralIncome.js";

export { CONFLICTS, conflictById } from "./conflicts.js";
export { SOURCES } from "./sources.js";
export {
  LIANTIS_QE_BASE_BY_TAX_YEAR,
  LIANTIS_QE_INTERMEDIATE_YEARS,
  LIANTIS_ENTREPRENEURIAL_DEDUCTION,
  resolveLiantisQeBase,
  resolveEntrepreneurialDeduction,
} from "./ippReform.js";
export {
  ISOC_ENTITY_TYPES,
  IPM_ENTITY_TYPES,
  IPP_ENTITY_TYPES,
  directorMinRemuneration,
} from "./isoc.js";
export { PLATFORM_RENTAL_SOURCE } from "./platformRental.js";
export {
  REGIONAL_TOURISM_SOURCE,
  REGIONAL_TOURISM_GAPS,
  normalizeTourismRegion,
  TOURISM_REGIONS,
} from "./regionalTourism.js";
export {
  PENSION_GUIDANCE_SOURCE,
  PENSION_GAPS,
  assessPensionGuidance,
  CADRE_V_FICHE_CODES,
} from "./pensionGuidance.js";
export {
  FOREIGN_INCOME_SOURCE,
  FOREIGN_INCOME_GAPS,
  assessForeignIncomeGuidance,
  assessBiztaxFiling,
  SPF_FOREIGN_APP_COUNTRIES,
  INR_QE_75_BY_INCOME_YEAR,
} from "./foreignIncomeGuidance.js";
export {
  CADASTRAL_SOURCE,
  RC_GAPS,
  RC_INDEX_BY_INCOME_YEAR,
  assessCadastralGuidance,
} from "./cadastralIncome.js";

export const KNOWLEDGE_BASE = [
  ...IPP_RULES,
  ...IPP_REFORM_RULES,
  ...ISOC_RULES,
  ...PLATFORM_RENTAL_RULES,
  ...REGIONAL_TOURISM_RULES,
  ...PENSION_GUIDANCE_RULES,
  ...FOREIGN_INCOME_RULES,
  ...CADASTRAL_RULES,
  ...VAT_RULES,
  ...VAT_RETURN_RULES,
  ...VAT_OPERATION_RULES,
  ...ACCOUNTING_RULES,
  ...EXPENSE_RULES,
  ...INVOICE_RULES,
  ...TAX_RULES,
  ...ADVISOR_RULES,
];
