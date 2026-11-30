// @ts-check
/**
 * Cloud OCR status — never fakes success.
 * Keys must be provided via env; none are committed.
 */

/**
 * @returns {{ status: "AVAILABLE"|"BLOCKED", provider: string|null, reason: string|null }}
 */
export function cloudOcrStatus() {
  const mindee = typeof import.meta !== "undefined" && import.meta.env?.VITE_MINDEE_API_KEY;
  const google = typeof import.meta !== "undefined" && import.meta.env?.VITE_GOOGLE_VISION_API_KEY;
  const azure = typeof import.meta !== "undefined" && import.meta.env?.VITE_AZURE_VISION_KEY;
  if (mindee) return { status: "AVAILABLE", provider: "mindee", reason: null };
  if (google) return { status: "AVAILABLE", provider: "google_vision", reason: null };
  if (azure) return { status: "AVAILABLE", provider: "azure_vision", reason: null };
  return {
    status: "BLOCKED",
    provider: null,
    reason: "Aucun fournisseur OCR cloud configuré (VITE_MINDEE_API_KEY / VITE_GOOGLE_VISION_API_KEY / VITE_AZURE_VISION_KEY). Pipeline local PDF+Tesseract utilisé.",
  };
}
