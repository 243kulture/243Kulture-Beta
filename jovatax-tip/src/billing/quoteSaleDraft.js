// @ts-check
/**
 * C4 — Quote accept → prepare invoice (not auto-sale) → AccountingEngine sale DRAFT on validate.
 * Peppol honesty BLOCKED if not live. No double booking. Commercial discounts → 708 coherent.
 */
import { createRun } from "../engine/core/run.js";
import { round2 } from "../engine/core/math.js";
import { convertQuoteToInvoice, isAcceptedQuote, isQuote } from "./quoteToInvoice.js";
import { canConvertQuoteToInvoice } from "./quoteSignatureAccess.js";
import { assertCatalogFeature } from "./featureAccess.js";
import { buildSalesJournalEntry } from "../engine/engines/journals.js";
import { assertBalanced } from "../engine/engines/assertBalanced.js";
import { enrichJournalLineVersioned, stampDraftLine, ACTIVE_CHART_DEFAULT } from "../engine/pcmn/resolveChart.js";
import { resolvePlanMapping } from "../engine/pcmn/simplifiedCatalog.js";
import { buildVatAccountContext } from "../engine/pcmn/vatContext.js";

/** In-memory idempotency for sale DRAFT keys (tip). */
const BOOKED_SALE_KEYS = new Set();

/**
 * After quote accept: prepare invoice document only — does NOT book sale.
 * @param {any} quote
 * @param {{
 *   invoiceId: string,
 *   date?: string,
 *   dueDays?: number,
 *   discountHt?: number,
 *   plan?: string,
 *   profileRow?: any,
 *   serverPlan?: any,
 * }} opts
 */
export function prepareInvoiceFromAcceptedQuote(quote, opts) {
  // EXISTING catalog: quote_convert_invoice (Pro 69+) — same gate as Dexxter convert.
  const planGate = assertCatalogFeature("quote_sale_draft", {
    plan: opts.plan,
    profileRow: opts.profileRow,
    serverPlan: opts.serverPlan,
  });
  if (!planGate.ok || !canConvertQuoteToInvoice(planGate.plan)) {
    return {
      ok: false,
      reason: planGate.ok ? "PLAN_GATE" : planGate.reason,
      message: planGate.message || "Conversion devis→facture réservée Pro 69 €+ (catalogue existant).",
      catalogFeature: planGate.catalogFeature || "quote_convert_invoice",
      minPlan: planGate.minPlan,
      autoSale: false,
    };
  }
  if (!isAcceptedQuote(quote) && !(isQuote(quote) && ["accepte", "accepted", "accepté"].includes(String(quote.statut || "").toLowerCase()))) {
    // Allow open quote → convert path still via convertQuoteToInvoice; this helper expects accepted.
    if (!isQuote(quote) || String(quote.statut || "").toLowerCase() === "converti") {
      return { ok: false, reason: "QUOTE_NOT_ACCEPTED", message: "Devis non accepté — pas de facture auto." };
    }
  }
  const converted = convertQuoteToInvoice(quote, {
    invoiceId: opts.invoiceId,
    date: opts.date,
    dueDays: opts.dueDays,
  });
  if (!converted.ok) return converted;

  const discountHt = Math.max(0, Number(opts.discountHt) || Number(quote.discountHt) || 0);
  const invoice = {
    ...converted.invoice,
    statut: "brouillon", // prepare only — not validated sale
    discountHt,
    saleBooked: false,
    peppol: false, // never imply live Peppol from this path
    peppolStatus: "BLOCKED",
    peppolHonesty: "Peppol emission BLOCKED — pas d'Access Point live / pas d'envoi depuis prepare.",
  };
  return {
    ok: true,
    quote: converted.quote,
    invoice,
    saleDraft: null,
    autoSale: false,
    message: "Facture préparée — validation humaine requise avant écriture de vente DRAFT.",
  };
}

/**
 * Business key to prevent double booking of the same invoice sale.
 * @param {{ id?: string, sourceQuoteId?: string, ht?: number, date?: string }} invoice
 */
export function saleBookingKey(invoice = {}) {
  return `sale|${invoice.id || ""}|${invoice.sourceQuoteId || ""}|${String(invoice.date || "").slice(0, 10)}|${round2(Number(invoice.ht) || 0).toFixed(2)}`;
}

/**
 * On invoice validate: build sale DRAFT via AccountingEngine/journals.
 * Never POSTED. Peppol stays BLOCKED. Discounts → 708.
 * @param {{
 *   invoice: any,
 *   validate?: boolean,
 *   chartVersionId?: string,
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   hasVatNumber?: boolean,
 *   bookedKeys?: Set<string>|string[],
 * }} input
 */
export function prepareSaleDraftOnInvoiceValidate(input = {}, opts = {}) {
  const run = createRun("QuoteSale.prepareSaleDraft", input, opts);
  const planGate = assertCatalogFeature("quote_sale_draft", {
    plan: input.plan,
    profileRow: input.profileRow,
    serverPlan: input.serverPlan,
  });
  if (!planGate.ok) {
    return run.finish({
      ok: false,
      reason: planGate.reason,
      message: planGate.message,
      catalogFeature: planGate.catalogFeature,
      status: "DRAFT",
      autoPosted: false,
    });
  }
  const invoice = input.invoice;
  if (!invoice || !invoice.id) {
    return run.finish({ ok: false, reason: "MISSING_INVOICE", status: "DRAFT" });
  }
  if (input.validate !== true) {
    return run.finish({
      ok: false,
      reason: "NOT_VALIDATED",
      message: "Validation facture requise avant écriture de vente.",
      status: "DRAFT",
      autoPosted: false,
    });
  }
  if (invoice.saleBooked === true) {
    return run.finish({
      ok: false,
      reason: "ALREADY_BOOKED",
      message: "Vente déjà préparée pour cette facture — pas de double booking.",
      status: "DRAFT",
    });
  }

  const key = saleBookingKey(invoice);
  const booked = input.bookedKeys
    ? input.bookedKeys instanceof Set
      ? input.bookedKeys
      : new Set(input.bookedKeys)
    : BOOKED_SALE_KEYS;
  if (booked.has(key)) {
    return run.finish({
      ok: false,
      reason: "DOUBLE_BOOKING",
      message: `Clé vente déjà utilisée : ${key}`,
      status: "DRAFT",
      businessKey: key,
    });
  }

  const chartVersionId = input.chartVersionId || ACTIVE_CHART_DEFAULT;
  const htGross = round2(Number(invoice.ht) || 0);
  const discountHt = round2(Math.max(0, Number(invoice.discountHt) || 0));
  const htNet = round2(htGross - discountHt);
  if (!(htNet > 0) && !(htGross > 0)) {
    return run.finish({ ok: false, reason: "INVALID_AMOUNT", status: "DRAFT" });
  }

  const vatCtx = buildVatAccountContext(input);
  const plan = resolvePlanMapping(vatCtx);
  const rate = vatCtx.vatAccountsActive ? (invoice.tva ?? 21) : 0;
  const vatOnNet = vatCtx.vatAccountsActive ? round2(htNet * (rate / 100)) : 0;

  // Base sale journal on net HT (after commercial discount)
  const sales = buildSalesJournalEntry(
    {
      date: invoice.date || new Date().toISOString().slice(0, 10),
      reference: invoice.id,
      ht: htNet,
      tva: vatOnNet,
      tauxTva: rate,
      label: invoice.objet || `Facture ${invoice.id}`,
      vatRegime: vatCtx.vatRegime,
      vatExempt: vatCtx.vatExempt,
      hasVatNumber: vatCtx.hasVatNumber,
    },
    opts
  );
  run.absorb(sales);

  let lines = (sales.result?.lines || []).map((l) =>
    enrichJournalLineVersioned(
      stampDraftLine({ ...l }, { versionId: chartVersionId }),
      { versionId: chartVersionId }
    )
  );

  // Commercial discount coherence: if discountHt > 0, add 708 lines (debit sales discount / credit clients reduction path)
  // Standard BE: remises accordées 708 (debit) against CA; clients net already on htNet.
  // When sale built on htNet, document discount as memo lines balanced via 708 / 700 adjustment:
  if (discountHt > 0) {
    const discountLines = [
      stampDraftLine(
        {
          account: "708",
          debit: discountHt,
          credit: 0,
          accountLabel: "Remises, ristournes et rabais accordés",
          status: "DRAFT",
        },
        { versionId: chartVersionId }
      ),
      stampDraftLine(
        {
          account: plan.sales || "700",
          debit: 0,
          credit: discountHt,
          accountLabel: "Chiffre d'affaires (contrepartie remise documentaire)",
          status: "DRAFT",
        },
        { versionId: chartVersionId }
      ),
    ].map((l) => enrichJournalLineVersioned(l, { versionId: chartVersionId }));
    lines = [...lines, ...discountLines];
  }

  const balance = assertBalanced(lines);
  booked.add(key);

  return run.finish({
    ok: balance.ok,
    status: "DRAFT",
    journal: "sales",
    lines,
    balance,
    htGross,
    discountHt,
    htNet,
    vat: vatOnNet,
    chartVersionId,
    businessKey: key,
    postingId: null,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
    autoPosted: false,
    saleBooked: true,
    invoiceId: invoice.id,
    sourceQuoteId: invoice.sourceQuoteId || null,
    peppolStatus: "BLOCKED",
    peppolHonesty: "Peppol BLOCKED — pas d'émission live depuis sale DRAFT.",
    honesty: "Écriture de vente DRAFT après validation facture — confirm humain ; pas de POSTED auto.",
  });
}

/** Full accept → prepare → (optional) validate sale chain. */
export function acceptQuotePrepareAndMaybeBook(input = {}, opts = {}) {
  const prep = prepareInvoiceFromAcceptedQuote(input.quote, {
    invoiceId: input.invoiceId,
    date: input.date,
    dueDays: input.dueDays,
    discountHt: input.discountHt,
    plan: input.plan,
    profileRow: input.profileRow,
    serverPlan: input.serverPlan,
  });
  if (!prep.ok) return prep;
  if (input.validateInvoice !== true) {
    return { ...prep, saleDraft: null, next: "human_validate_invoice" };
  }
  const sale = prepareSaleDraftOnInvoiceValidate(
    {
      invoice: prep.invoice,
      validate: true,
      chartVersionId: input.chartVersionId,
      vatRegime: input.vatRegime,
      vatExempt: input.vatExempt,
      hasVatNumber: input.hasVatNumber,
      bookedKeys: input.bookedKeys,
      plan: input.plan,
      profileRow: input.profileRow,
      serverPlan: input.serverPlan,
    },
    opts
  );
  return {
    ...prep,
    invoice: { ...prep.invoice, statut: "validée", saleBooked: sale.result?.saleBooked === true },
    saleDraft: sale.result,
  };
}

export function resetSaleBookingKeys() {
  BOOKED_SALE_KEYS.clear();
}
