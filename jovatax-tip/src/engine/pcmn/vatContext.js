// @ts-check
/**
 * Contexte TVA pour activation des comptes 411/451.
 * Métiers exonérés : comptes TVA optionnels / inactifs — pas de fausse écriture TVA.
 */
import { vatAccountsActive } from "./simplifiedCatalog.js";

/**
 * @param {{
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   chargesVat?: boolean,
 *   deductsVat?: boolean,
 *   hasVatNumber?: boolean|null,
 *   vatNumber?: string|null,
 *   activity?: string|null,
 *   profile?: Record<string, any>,
 * }} input
 */
export function buildVatAccountContext(input = {}) {
  const profile = input.profile || {};
  const get = (k) => {
    const v = profile[k];
    if (v && typeof v === "object" && "value" in v) return v.value;
    return v;
  };
  const regime = input.vatRegime ?? get("vat.regime") ?? null;
  const vatNumber = input.vatNumber ?? get("identity.vatNumber") ?? get("vat.number") ?? null;
  const hasVatNumber =
    input.hasVatNumber != null
      ? input.hasVatNumber
      : vatNumber != null && String(vatNumber).trim() !== "";
  const ctx = {
    vatRegime: regime,
    vatExempt: input.vatExempt === true,
    chargesVat: input.chargesVat,
    deductsVat: input.deductsVat,
    hasVatNumber,
    activity: input.activity ?? get("activity.sector") ?? get("profession.label") ?? null,
  };
  const active = vatAccountsActive(ctx);
  return {
    ...ctx,
    vatAccountsActive: active,
    honesty: active
      ? "Comptes TVA 411/451 actifs — écritures DRAFT seulement."
      : "Comptes TVA inactifs (exonération / franchise / numéro TVA absent) — pas d'imputation 411/451.",
  };
}
