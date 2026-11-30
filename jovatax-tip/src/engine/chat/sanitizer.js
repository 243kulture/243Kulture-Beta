// @ts-check

/**
 * Internal provenance must never reach the user. Any sentence mentioning course material,
 * teachers, documents or internal rule identifiers is removed from assistant output.
 */
export const FORBIDDEN = [
  /(?<!(en|au) )\bcours\b/i,
  /\bprofesseure?s?\b/i,
  /\bprof\b\.?/i,
  /\bpdf\b/i,
  /\bsyllabus\b/i,
  /\bchapitres?\b/i,
  /\bexercices? corrig[ée]s?\b/i,
  /\binterrogation[- ]isoc\b/i,
  /\bdeclaration[- ]isoc\b/i,
  /\bisoc[- ]syllabus\b/i,
  /\bimpots[- ]sur[- ]le[- ]resultat\b/i,
  /\bles[- ]differentes[- ]reserves\b/i,
  /\ble[- ]regime[- ]des[- ]rdt\b/i,
  /\bsource\s*:/i,
  /\bsourceInternal\b/i,
  /\bselon (le|la|les|l')\s*(cours|prof|document|pdf|syllabus|support|corpus)/i,
  /\bj['']ai lu (vos|tes|les) (pdf|syllabus|cours|documents?)/i,
  /\b(IPP|VAT|ACC|EXP|INV|TAX|ADV|ISOC|LIANTIS)_[A-Z0-9_]+\b/,
  /\b(CONFLICT|ANOMALY)_[A-Z0-9_]+\b/,
  /\b(SOL|COMPTA|ISOC)_\w+/,
  /\bmedia\/jovatax-isoc-sources\b/i,
  /\b(SPF|TW|TV|BXL|NOTAIRE|MYPENSION|EJUSTICE)_[A-Z0-9_]+\b/,
  /\bmedia\/jovatax-airbnb-spf-sources\b/i,
  /\bmedia\/jovatax-pension-foreign-sources\b/i,
  /\bmedia\/jovatax-isoc-sources\b/i,
  /\bREGIONAL_TOURISM_GAPS\b/,
  /\b(PENSION|FOREIGN_INCOME|RC)_GAPS\b/,
  /\bGAP_(PENSION|FOREIGN|RC|TOB|PCC|BIZTAX|MYPENSION)_[A-Z0-9_]+\b/,
  /\bCADRE_V_FICHE_CODES\b/,
  /\bINR_QE_75_BY_INCOME_YEAR\b/,
  /\bRC_INDEX_BY_INCOME_YEAR\b/,
];

/** @param {string} text */
export const containsForbidden = (text) => FORBIDDEN.some((re) => re.test(text));

/** Removes sentences (or lines) that contain forbidden references. @param {string} text */
export function sanitize(text) {
  return text
    .split("\n")
    .map((line) => line.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý«"•–-])/).filter((s) => !containsForbidden(s)).join(" "))
    .filter((line, i, arr) => line.trim() !== "" || (i > 0 && arr[i - 1].trim() !== ""))
    .join("\n")
    .trim();
}
