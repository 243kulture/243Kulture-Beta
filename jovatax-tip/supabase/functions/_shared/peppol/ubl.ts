/** Port serveur aligné sur src/peppol/ubl.js (EN16931 / BIS 3.0). */

function round(n: number) {
  return Math.round(n * 100) / 100;
}

function escapeXml(s: string) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const be = (n: string) => (n || "").replace(/\D/g, "").replace(/^BE/i, "");

/** Checksum BCE/KBO belge (10 chiffres) — PEPPOL-COMMON-R043. */
export function isValidBelgianEnterpriseDigits(digits: string): boolean {
  const d = String(digits || "").replace(/\D/g, "");
  if (d.length !== 10) return false;
  const base = Number(d.slice(0, 8));
  const check = Number(d.slice(8));
  if (!Number.isFinite(base) || !Number.isFinite(check)) return false;
  return 97 - (base % 97) === check;
}

export function buildUblInvoiceXml(inv: any, seller: any) {
  const taux = inv.tauxTva ?? inv.tva ?? 21;
  const vat = round(inv.ht * (taux / 100));
  const id = inv.id || "INV-DRAFT";
  const issue = inv.date || new Date().toISOString().slice(0, 10);
  const due = inv.echeance || issue;
  const sellerKbo = be(seller.enterpriseNumber);
  const buyerKbo = be(inv.numeroEntreprise);
  const sellerVat = be(seller.vatNumber || seller.enterpriseNumber);
  const buyerRef = inv.buyerReference || inv.reference || id;
  const addr = (country: string, kbo: string, vatDigits: string, name: string, street: string, city: string, zip: string) => `
  <cac:Party>
    <cbc:EndpointID schemeID="0208">${escapeXml(kbo)}</cbc:EndpointID>
    <cac:PartyIdentification><cbc:ID schemeID="0208">${escapeXml(kbo)}</cbc:ID></cac:PartyIdentification>
    <cac:PartyName><cbc:Name>${escapeXml(name)}</cbc:Name></cac:PartyName>
    <cac:PostalAddress>
      <cbc:StreetName>${escapeXml(street || "—")}</cbc:StreetName>
      <cbc:CityName>${escapeXml(city || "—")}</cbc:CityName>
      <cbc:PostalZone>${escapeXml(zip || "—")}</cbc:PostalZone>
      <cac:Country><cbc:IdentificationCode>${country}</cbc:IdentificationCode></cac:Country>
    </cac:PostalAddress>
    <cac:PartyTaxScheme>
      <cbc:CompanyID>${escapeXml(vatDigits ? `BE${vatDigits}` : "")}</cbc:CompanyID>
      <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
    </cac:PartyTaxScheme>
    <cac:PartyLegalEntity>
      <cbc:RegistrationName>${escapeXml(name)}</cbc:RegistrationName>
      <cbc:CompanyID schemeID="0208">${escapeXml(kbo)}</cbc:CompanyID>
    </cac:PartyLegalEntity>
  </cac:Party>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${escapeXml(id)}</cbc:ID>
  <cbc:IssueDate>${issue}</cbc:IssueDate>
  <cbc:DueDate>${due}</cbc:DueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cbc:BuyerReference>${escapeXml(buyerRef)}</cbc:BuyerReference>
  <cac:AccountingSupplierParty>${addr("BE", sellerKbo, sellerVat, seller.name || "Vendeur", seller.street, seller.city, seller.postalZone)}</cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>${addr("BE", buyerKbo, buyerKbo, inv.client, inv.clientStreet || "—", inv.clientCity || "—", inv.clientPostal || "—")}</cac:AccountingCustomerParty>
  <cac:PaymentMeans>
    <cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>
    <cbc:PaymentID>${escapeXml(id)}</cbc:PaymentID>
  </cac:PaymentMeans>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="EUR">${vat.toFixed(2)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="EUR">${inv.ht.toFixed(2)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="EUR">${vat.toFixed(2)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>${taux}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="EUR">${inv.ht.toFixed(2)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="EUR">${inv.ht.toFixed(2)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="EUR">${(inv.ht + vat).toFixed(2)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="EUR">${(inv.ht + vat).toFixed(2)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine>
    <cbc:ID>1</cbc:ID>
    <cbc:InvoicedQuantity unitCode="C62">1</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="EUR">${inv.ht.toFixed(2)}</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>${escapeXml(inv.objet || "Prestation")}</cbc:Name>
      <cac:ClassifiedTaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>${taux}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="EUR">${inv.ht.toFixed(2)}</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>
</Invoice>`;
}

/** Aligné sur src/peppol/validation.js — hint structurel, pas XSD/EN16931. */
export function validateUblStructure(xml: string) {
  const errors: { code: string; message: string }[] = [];
  const level = "structural_bis3_hint" as const;
  if (!xml || typeof xml !== "string") {
    errors.push({ code: "UBL_MISSING", message: "Document UBL absent." });
    return { ok: false, errors, level };
  }
  const required: [string, string | null][] = [
    ["CustomizationID", "urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0"],
    ["ProfileID", "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0"],
    ["cbc:EndpointID", null],
    ['schemeID="0208"', null],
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
  return { ok: errors.length === 0, errors, level };
}

export function validatePeppolSeller(seller: Record<string, unknown>) {
  const errors: { code: string; message: string }[] = [];
  const digits = (n: unknown) => String(n || "").replace(/\D/g, "").replace(/^BE/i, "");
  const kbo = digits(seller.enterpriseNumber);
  if (!kbo) errors.push({ code: "SELLER_KBO", message: "KBO vendeur requis." });
  else if (kbo.length === 10 && !isValidBelgianEnterpriseDigits(kbo)) {
    errors.push({ code: "SELLER_KBO_CHECKSUM", message: "Checksum BCE/KBO vendeur invalide." });
  }
  if (!String(seller.name || "").trim()) errors.push({ code: "SELLER_NAME", message: "Nom légal vendeur requis." });
  if (!String(seller.street || "").trim()) errors.push({ code: "SELLER_STREET", message: "Adresse vendeur requise." });
  if (!String(seller.city || "").trim()) errors.push({ code: "SELLER_CITY", message: "Ville vendeur requise." });
  if (!String(seller.postalZone || "").trim()) errors.push({ code: "SELLER_POSTAL", message: "Code postal vendeur requis." });
  return { ok: errors.length === 0, errors };
}
