// @ts-check
/**
 * Hide-grey for testers: internal jargon / legal “À VALIDER” / Auth hints
 * only when VITE_SHOW_LEGAL_DEV_STATUS=true (admin/dev). Default OFF.
 */

export function showLegalValidationChrome() {
  return import.meta.env.VITE_SHOW_LEGAL_DEV_STATUS === "true";
}

/** Auth / Autofill / Session meta spoilers — same gate as legal chrome. */
export function showInternalAuthHints() {
  return showLegalValidationChrome();
}

/**
 * @param {string} internalCopy
 * @param {string} testerCopy
 */
export function testerFacingBlockedCopy(internalCopy, testerCopy) {
  return showLegalValidationChrome() ? internalCopy : testerCopy;
}

/** Raw engine status codes (CONFIRMED/…) — testers see friendly labels only. */
export function showRawConfidenceCodes() {
  return showLegalValidationChrome();
}

/**
 * CGU/Privacy status chip — hide « À VALIDER … » for testers.
 * @param {string} status
 */
export function testerFacingLegalStatus(status) {
  return showLegalValidationChrome() ? status : "";
}

/**
 * Soften Auth / env jargon (MISSING_CREDENTIALS, VITE_*, etc.) for testers.
 * @param {string|null|undefined} message
 */
export function testerFacingAuthError(message) {
  const m = String(message || "").trim();
  if (!m) return m;
  if (showInternalAuthHints()) return m;
  if (
    /MISSING_CREDENTIALS|VITE_SUPABASE|anon[_ ]?key|service_role|supabase\.co\/auth|Invalid API key|Failed to fetch/i.test(
      m
    )
  ) {
    return "Connexion indisponible pour le moment. Réessaie plus tard.";
  }
  return m;
}

/** Codes PCMN / DRAFT bruts — masqués pour testeurs. */
export function showPcmnInternalCodes() {
  return showLegalValidationChrome();
}

/**
 * Libellé statut écriture pour UI.
 * @param {string} status
 */
export function ledgerStatusLabel(status) {
  const s = String(status || "DRAFT").toUpperCase();
  if (showPcmnInternalCodes()) return s;
  if (s === "DRAFT") return "Brouillon";
  if (s === "POSTED") return "Comptabilisé";
  if (s === "VOID") return "Annulé";
  if (s === "INACTIVE") return "Non applicable";
  return "Brouillon";
}

