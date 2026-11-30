// @ts-check
/** Provenance of an expense / invoice / document entry. */
export const DOCUMENT_SOURCE = Object.freeze({
  MANUAL: "MANUAL",
  OCR: "OCR",
  PEPPOL: "PEPPOL",
});

/** @param {unknown} value */
export function normalizeDocumentSource(value) {
  const v = String(value || "").toUpperCase();
  if (v === DOCUMENT_SOURCE.OCR || v === DOCUMENT_SOURCE.PEPPOL || v === DOCUMENT_SOURCE.MANUAL) return v;
  return DOCUMENT_SOURCE.MANUAL;
}
