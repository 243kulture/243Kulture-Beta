#!/usr/bin/env node
/**
 * Test réseau Billit sandbox (optionnel). Ne s'exécute pas sans opt-in explicite.
 * Prérequis (env, jamais en git) :
 *   PEPPOL_SANDBOX_RUN=1
 *   PEPPOL_SANDBOX_BASE_URL, PEPPOL_SANDBOX_PARTY, PEPPOL_SANDBOX_API_KEY
 *   PEPPOL_SANDBOX_BUYER_BE (numéro BE destinataire test Peppol)
 * Usage: node scripts/peppol-sandbox-test.mjs
 * Ne logue aucune clé API. N'invente aucune identité vendeur. Aucun faux succès.
 */
const run = process.env.PEPPOL_SANDBOX_RUN === "1";
const baseUrl = (process.env.PEPPOL_SANDBOX_BASE_URL || "").replace(/\/$/, "");
const party = process.env.PEPPOL_SANDBOX_PARTY;
const apiKey = process.env.PEPPOL_SANDBOX_API_KEY;
const buyerBe = process.env.PEPPOL_SANDBOX_BUYER_BE;

const out = { result: "BLOCKED", steps: {} };

if (!run) {
  out.reason = "PEPPOL_SANDBOX_RUN≠1 — test sandbox ignoré (comportement attendu sans credentials).";
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}

const missing = [];
if (!baseUrl) missing.push("PEPPOL_SANDBOX_BASE_URL");
if (!party) missing.push("PEPPOL_SANDBOX_PARTY");
if (!apiKey) missing.push("PEPPOL_SANDBOX_API_KEY");
if (!buyerBe) missing.push("PEPPOL_SANDBOX_BUYER_BE");

if (missing.length) {
  out.reason = "env_incomplete";
  out.missing = missing;
  console.log(JSON.stringify(out, null, 2));
  process.exit(1);
}

const buyerDigits = buyerBe.replace(/\D/g, "").replace(/^BE/i, "");
const authHeaders = { PartyID: party, ApiKey: apiKey, Accept: "application/json" };

function isValidBelgianEnterpriseDigits(digits) {
  const d = String(digits || "").replace(/\D/g, "");
  if (d.length !== 10) return false;
  const base = Number(d.slice(0, 8));
  const check = Number(d.slice(8));
  return Number.isFinite(base) && Number.isFinite(check) && 97 - (base % 97) === check;
}

async function accountInformation() {
  const url = `${baseUrl}/v1/account/accountInformation`;
  const res = await fetch(url, { headers: authHeaders });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function assessSeller(accountData) {
  const companies = accountData?.Companies || [];
  const company = companies.find((c) => String(c.PartyID) === String(party)) || companies[0];
  if (!company) {
    return { ready: false, missing: ["Companies[] vide — Party introuvable"], partyId: null };
  }
  const missingFields = [];
  const name = (company.Name || company.DisplayName || "").trim();
  if (!name) missingFields.push("Name");
  // Never invent — only accept explicit VATNumber from MyBillit API
  const vatDigits = company.VATNumber
    ? String(company.VATNumber).replace(/\D/g, "").replace(/^BE/i, "")
    : "";
  if (!vatDigits) missingFields.push("VATNumber");
  else if (!isValidBelgianEnterpriseDigits(vatDigits)) missingFields.push("VATNumber_checksum");
  const addrs = company.Addresses || [];
  const addr = addrs.find((a) => a.Street || a.StreetName || a.City || a.Zipcode) || addrs[0] || {};
  const street = (addr.Street || addr.StreetName || "").trim();
  const city = (addr.City || "").trim();
  const zip = (addr.Zipcode || addr.PostalZone || "").trim();
  if (!street) missingFields.push("Addresses.Street");
  if (!city) missingFields.push("Addresses.City");
  if (!zip) missingFields.push("Addresses.Zipcode");
  return {
    ready: missingFields.length === 0,
    missing: missingFields,
    partyId: company.PartyID,
    apiAllowed: Boolean(company.APIAllowed),
    sendUbl: Boolean(company.SendUBL),
    hasName: Boolean(name),
    hasVat: Boolean(vatDigits),
    // identity fields only when ready — used for UBL; never invent
    identity: missingFields.length === 0
      ? { name, vatDigits, street, city, zip, country: addr.CountryCode || "BE" }
      : null,
  };
}

async function lookup() {
  const participantId = buyerBe.includes(":") ? buyerBe : `0208:${buyerDigits}`;
  const url = `${baseUrl}/v1/peppol/participantInformation/${encodeURIComponent(participantId)}`;
  const res = await fetch(url, { headers: authHeaders });
  const data = await res.json().catch(() => ({}));
  const caps = JSON.stringify(data).toLowerCase();
  const registered = Boolean(data?.Registered ?? data?.registered ?? caps.includes('"registered":true'));
  const supportsBis3 = caps.includes("bisv3invoice");
  return { status: res.status, registered, supportsBis3, participantId };
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** UBL construit uniquement à partir de l'identité MyBillit API + buyer env — zéro invention vendeur. */
function buildUblFromSeller(identity) {
  const sellerKbo = identity.vatDigits;
  const issue = new Date().toISOString().slice(0, 10);
  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
  xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
  xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>SANDBOX-SMOKE-1</cbc:ID>
  <cbc:IssueDate>${issue}</cbc:IssueDate>
  <cbc:DueDate>${issue}</cbc:DueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cbc:BuyerReference>SANDBOX-SMOKE-1</cbc:BuyerReference>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cbc:EndpointID schemeID="0208">${escapeXml(sellerKbo)}</cbc:EndpointID>
      <cac:PartyIdentification><cbc:ID schemeID="0208">${escapeXml(sellerKbo)}</cbc:ID></cac:PartyIdentification>
      <cac:PartyName><cbc:Name>${escapeXml(identity.name)}</cbc:Name></cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>${escapeXml(identity.street)}</cbc:StreetName>
        <cbc:CityName>${escapeXml(identity.city)}</cbc:CityName>
        <cbc:PostalZone>${escapeXml(identity.zip)}</cbc:PostalZone>
        <cac:Country><cbc:IdentificationCode>${escapeXml(identity.country || "BE")}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>BE${escapeXml(sellerKbo)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(identity.name)}</cbc:RegistrationName>
        <cbc:CompanyID schemeID="0208">${escapeXml(sellerKbo)}</cbc:CompanyID>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cbc:EndpointID schemeID="0208">${escapeXml(buyerDigits)}</cbc:EndpointID>
      <cac:PartyIdentification><cbc:ID schemeID="0208">${escapeXml(buyerDigits)}</cbc:ID></cac:PartyIdentification>
      <cac:PartyName><cbc:Name>Sandbox Buyer</cbc:Name></cac:PartyName>
      <cac:PostalAddress>
        <cbc:StreetName>Test</cbc:StreetName>
        <cbc:CityName>Bruxelles</cbc:CityName>
        <cbc:PostalZone>1000</cbc:PostalZone>
        <cac:Country><cbc:IdentificationCode>BE</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>BE${escapeXml(buyerDigits)}</cbc:CompanyID>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>Sandbox Buyer</cbc:RegistrationName>
        <cbc:CompanyID schemeID="0208">${escapeXml(buyerDigits)}</cbc:CompanyID>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:PaymentMeans>
    <cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>
    <cbc:PaymentID>SANDBOX-SMOKE-1</cbc:PaymentID>
  </cac:PaymentMeans>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="EUR">21.00</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="EUR">100.00</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="EUR">21.00</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>21</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="EUR">100.00</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="EUR">100.00</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="EUR">121.00</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="EUR">121.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine>
    <cbc:ID>1</cbc:ID>
    <cbc:InvoicedQuantity unitCode="C62">1</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="EUR">100.00</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>Sandbox smoke</cbc:Name>
      <cac:ClassifiedTaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>21</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="EUR">100.00</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>
</Invoice>`;
}

async function sendXml(ubl) {
  const url = `${baseUrl}/v1/peppol/sendxml`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      PartyID: party,
      ApiKey: apiKey,
    },
    body: JSON.stringify({ XML: ubl }),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  const apMessageId =
    data?.InboxItemID ??
    data?.inboxItemID ??
    data?.MessageId ??
    data?.messageId ??
    data?.Id ??
    data?.id ??
    text.match(/<(?:InboxItemID|MessageId)[^>]*>([^<]+)/i)?.[1];
  const errorCode = data?.errors?.[0]?.Code || data?.Code || null;
  return { status: res.status, apMessageId, errorCode, hasBody: Boolean(text) };
}

try {
  const acct = await accountInformation();
  out.steps.auth = { httpStatus: acct.status, ok: acct.status === 200 };
  if (acct.status !== 200) {
    out.result = "FAIL";
    out.reason = "auth_failed";
    console.log(JSON.stringify(out, null, 2));
    process.exit(1);
  }

  const seller = assessSeller(acct.data);
  out.steps.seller = {
    partyId: seller.partyId,
    ready: seller.ready,
    missing: seller.missing,
    apiAllowed: seller.apiAllowed,
    sendUbl: seller.sendUbl,
  };

  const lu = await lookup();
  out.steps.lookup = {
    httpStatus: lu.status,
    registered: lu.registered,
    supportsBis3: lu.supportsBis3,
    participantId: lu.participantId,
  };
  if (!lu.registered || !lu.supportsBis3) {
    out.result = "BLOCKED";
    out.reason = "buyer_not_on_peppol_test_network";
    console.log(JSON.stringify(out, null, 2));
    process.exit(1);
  }

  if (!seller.ready || !seller.identity) {
    out.result = "BLOCKED";
    out.reason = "seller_identity_incomplete_mybillit";
    out.humanAction =
      "Compléter la société Party dans MyBillit sandbox (Name, VATNumber, adresse) — pas d'identité inventée côté agent.";
    out.steps.send = { skipped: true, reason: "preconditions_not_met" };
    console.log(JSON.stringify(out, null, 2));
    process.exit(1);
  }

  const ubl = buildUblFromSeller(seller.identity);
  out.steps.ubl = { bytes: ubl.length, fromMyBillitIdentity: true };
  const send = await sendXml(ubl);
  out.steps.send = {
    httpStatus: send.status,
    hasApMessageId: Boolean(send.apMessageId),
    errorCode: send.errorCode || undefined,
  };
  if (send.apMessageId) {
    out.result = "PASS";
    out.apMessageIdPrefix = String(send.apMessageId).slice(0, 8) + "…";
  } else {
    out.result = "FAIL";
    out.reason = "no_ap_message_id_in_response";
  }
  console.log(JSON.stringify(out, null, 2));
  process.exit(out.result === "PASS" ? 0 : 1);
} catch (e) {
  out.result = "FAIL";
  out.reason = "network_error";
  out.error = e instanceof Error ? e.message : String(e);
  console.log(JSON.stringify(out, null, 2));
  process.exit(1);
}
