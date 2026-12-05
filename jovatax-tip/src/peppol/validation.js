// @ts-check

/** @typedef {{ ok: boolean, errors: Array<{ code: string, message: string }>, level: "structural_bis3_hint" }} UblValidationResult */

/**
 * Checksum BCE/KBO belge (10 chiffres) — aligné PEPPOL-COMMON-R043.
 * @param {string} digits
 */
export function isValidBelgianEnterpriseDigits(digits) {
  const d = String(digits || "").replace(/\D/g, "");
  if (d.length !== 10) return false;
  const base = Number(d.slice(0, 8));
  const check = Number(d.slice(8));
  if (!Number.isFinite(base) || !Number.isFinite(check)) return false;
  return 97 - (base % 97) === check;
}

/**
 * Validation structurelle indicative (présence de blocs UBL / profil BIS 3.0).
 * Ne remplace pas XSD EN16931 ni validation Schematron Peppol.
 * @param {string} xml
 * @returns {UblValidationResult}
 */
export function validateUblStructure(xml) {
  /** @type {Array<{ code: string, message: string }>} */
  const errors = [];
  if (!xml || typeof xml !== "string") {
    errors.push({ code: "UBL_MISSING", message: "Document UBL absent." });
    return { ok: false, errors, level: "structural_bis3_hint" };
  }
  const required = [
    ["CustomizationID", "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0"],
    ["ProfileID", "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0"],
    ["cbc:EndpointID", null],
    ["schemeID=\"0208\"", null],
    ["AccountingSupplierParty", null],
    ["AccountingCustomerParty", null],
    ["PartyTaxScheme", null],
    ["PartyLegalEntity", null],
    ["BuyerReference", null],
    ["PaymentMeans", null],
    ["TaxSubtotal", null],
    ["ClassifiedTaxCategory", null],
    ["LegalMonetaryTotal", null],
    ["cbc:PayableAmount", null],
    ["InvoiceLine", null],
    ["InvoiceTypeCode>380", null],
  ];
  for (const [tag, value] of required) {
    if (!xml.includes(tag)) errors.push({ code: "UBL_REQUIRED", message: `Élément ou marqueur attendu manquant : ${tag}.` });
    if (value && !xml.includes(value)) errors.push({ code: "UBL_PROFILE", message: `Profil Peppol BIS 3.0 attendu (${tag}).` });
  }
  if (!/<cac:Item>[\s\S]*<cac:ClassifiedTaxCategory>[\s\S]*<\/cac:Item>/.test(xml)) {
    errors.push({ code: "UBL_TAX_IN_ITEM", message: "ClassifiedTaxCategory doit être dans Item (BIS 3.0)." });
  }
  const payable = xml.match(/<cbc:PayableAmount[^>]*>([0-9.]+)</);
  if (payable && Number(payable[1]) <= 0) {
    errors.push({ code: "UBL_AMOUNT", message: "Montant payable doit être > 0." });
  }
  const kboTags = xml.match(/schemeID="0208">(\d+)/g) || [];
  for (const tag of kboTags) {
    const digits = tag.replace(/.*>(\d+)/, "$1");
    if (digits.length < 9) errors.push({ code: "UBL_KBO", message: `Identifiant 0208 trop court : ${digits}.` });
    else if (digits.length === 10 && !isValidBelgianEnterpriseDigits(digits)) {
      errors.push({ code: "UBL_KBO_CHECKSUM", message: `Checksum BCE/KBO invalide (R043) : ${digits}.` });
    }
  }
  return { ok: errors.length === 0, errors, level: "structural_bis3_hint" };
}
