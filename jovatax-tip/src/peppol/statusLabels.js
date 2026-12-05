// @ts-check
import { showLegalValidationChrome } from "../legal/legalDevChrome.js";

/**
 * Libellés Peppol BETA V0.1 — honnêteté produit.
 * Ne jamais afficher « envoyée » / succès réseau sans apMessageId réel.
 * Hide-grey : pas de badge « EXPERIMENTAL » côté testeurs.
 */
export const PEPPOL_BETA_STATUS = "EXPERIMENTAL / SANDBOX BLOCKED";

export const PEPPOL_BETA_SHORT = "EXPERIMENTAL · SANDBOX BLOCKED";

export const PEPPOL_TESTER_SHORT = "indisponible pour l’instant";

export const PEPPOL_EMISSION_UNAVAILABLE =
  "Émission Peppol réelle temporairement indisponible (identité vendeur Billit Sandbox / Access Point). Prévisualisation UBL possible ; aucun envoi réseau simulé.";

/**
 * @param {{ peppolStatus?: string|null, apMessageId?: string|null, peppolBlockedReason?: string|null }} inv
 */
export function peppolInvoiceBadgeLabel(inv) {
  if (inv?.apMessageId) {
    return showLegalValidationChrome()
      ? `Peppol · soumis (${inv.apMessageId})`
      : "Peppol · soumis";
  }
  const short = showLegalValidationChrome() ? PEPPOL_BETA_SHORT : PEPPOL_TESTER_SHORT;
  return `Peppol · ${short}`;
}
