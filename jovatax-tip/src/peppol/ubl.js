// @ts-check

/**
 * UBL 2.1 Invoice — Peppol BIS Billing 3.0 / EN16931 (champs étendus).
 * Aligné structure typique Billit (ClassifiedTaxCategory dans Item, BuyerReference, PartyLegalEntity).
 * @param {any} inv
 * @param {import("./seller.js").normalizePeppolSeller extends (...a: any) => infer R ? R : any} seller
 */
export function buildUblInvoiceXml(inv, seller) {
  const be = (n) => (n || "").replace(/\D/g, "").replace(/^BE/i, "");
  const taux = inv.tauxTva ?? inv.tva ?? 21;
  const vat = round(inv.ht * (taux / 100));
  const id = inv.id || "INV-DRAFT";
  const issue = inv.date || new Date().toISOString().slice(0, 10);
  const due = inv.echeance || issue;
  const sellerKbo = be(seller.enterpriseNumber);
  const buyerKbo = be(inv.numeroEntreprise);
  const sellerVat = be(seller.vatNumber || seller.enterpriseNumber);
  const buyerRef = inv.buyerReference || inv.reference || id;
  const addr = (party, kbo, vatDigits, name, street, city, zip) => `
  <cac:Party>
    <cbc:EndpointID schemeID="0208">${escapeXml(kbo)}</cbc:EndpointID>
    <cac:PartyIdentification><cbc:ID schemeID="0208">${escapeXml(kbo)}</cbc:ID></cac:PartyIdentification>
    <cac:PartyName><cbc:Name>${escapeXml(name)}</cbc:Name></cac:PartyName>
    <cac:PostalAddress>
      <cbc:StreetName>${escapeXml(street || "—")}</cbc:StreetName>
      <cbc:CityName>${escapeXml(city || "—")}</cbc:CityName>
      <cbc:PostalZone>${escapeXml(zip || "—")}</cbc:PostalZone>
      <cac:Country><cbc:IdentificationCode>${party}</cbc:IdentificationCode></cac:Country>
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
  <cac:AccountingSupplierParty>
    ${addr("BE", sellerKbo, sellerVat, seller.name || "Vendeur", seller.street, seller.city, seller.postalZone)}
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    ${addr("BE", buyerKbo, buyerKbo, inv.client, inv.clientStreet || "—", inv.clientCity || "—", inv.clientPostal || "—")}
  </cac:AccountingCustomerParty>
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

function round(n) {
  return Math.round(n * 100) / 100;
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
