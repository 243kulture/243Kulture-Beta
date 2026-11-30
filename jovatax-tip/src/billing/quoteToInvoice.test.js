import { describe, it, expect } from "vitest";
import {
  isQuote,
  isAcceptedQuote,
  isRevenueInvoice,
  onlyRevenueInvoices,
  createQuoteDraft,
  convertQuoteToInvoice,
} from "./quoteToInvoice.js";

describe("quoteToInvoice — Module A P0", () => {
  it("legacy factures sans docKind restent des factures de CA", () => {
    const f = { id: "F-1", ht: 100, statut: "en attente" };
    expect(isRevenueInvoice(f)).toBe(true);
    expect(isQuote(f)).toBe(false);
  });

  it("crée un devis (docKind quote, statut devis)", () => {
    const r = createQuoteDraft({
      id: "D-1",
      client: "Atelier Nord",
      objet: "Mission conseil",
      ht: 500,
      tva: 21,
      clientType: "particulier",
    });
    expect(r.ok).toBe(true);
    expect(r.quote.docKind).toBe("quote");
    expect(r.quote.statut).toBe("devis");
    expect(r.quote.peppol).toBe(false);
    expect(isQuote(r.quote)).toBe(true);
    expect(isRevenueInvoice(r.quote)).toBe(false);
  });

  it("refuse devis sans montant", () => {
    const r = createQuoteDraft({ id: "D-x", client: "X", ht: 0 });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("INVALID_QUOTE_INPUT");
  });

  it("convertit devis → facture avec lien ids ; devis hors CA", () => {
    const created = createQuoteDraft({
      id: "D-2",
      client: "Studio BE",
      ht: 1000,
      tva: 21,
      clientType: "pro",
      numeroEntreprise: "BE0456.789.123",
    });
    expect(created.ok).toBe(true);
    const conv = convertQuoteToInvoice(created.quote, { invoiceId: "F-99", date: "2026-11-04" });
    expect(conv.ok).toBe(true);
    expect(conv.invoice.id).toBe("F-99");
    expect(conv.invoice.docKind).toBe("invoice");
    expect(conv.invoice.sourceQuoteId).toBe("D-2");
    expect(conv.invoice.statut).toBe("en attente");
    expect(conv.invoice.source).toBe("quote_conversion");
    expect(conv.quote.statut).toBe("converti");
    expect(conv.quote.convertedToInvoiceId).toBe("F-99");
    expect(isRevenueInvoice(conv.invoice)).toBe(true);
    expect(isRevenueInvoice(conv.quote)).toBe(false);
    expect(onlyRevenueInvoices([created.quote, conv.invoice, conv.quote])).toEqual([conv.invoice]);
  });

  it("refuse double conversion (pas de fausse 2ᵉ facture)", () => {
    const q = createQuoteDraft({ id: "D-3", client: "Y", ht: 10 }).quote;
    const first = convertQuoteToInvoice(q, { invoiceId: "F-1" });
    const second = convertQuoteToInvoice(first.quote, { invoiceId: "F-2" });
    expect(second.ok).toBe(false);
    expect(second.reason).toBe("ALREADY_CONVERTED");
  });

  it("n'invente jamais un statut sent / envoyé", () => {
    const q = createQuoteDraft({ id: "D-4", client: "Z", ht: 20 }).quote;
    const conv = convertQuoteToInvoice(q, { invoiceId: "F-10" });
    expect(JSON.stringify(conv)).not.toMatch(/"sent"|"envoy/i);
    expect(conv.invoice.statut).toBe("en attente");
  });

  it("convertit aussi un devis déjà accepté", () => {
    const q = {
      ...createQuoteDraft({ id: "Q-9", client: "Acc", ht: 50 }).quote,
      statut: "accepte",
      pdfLocked: true,
    };
    expect(isAcceptedQuote(q)).toBe(true);
    const conv = convertQuoteToInvoice(q, { invoiceId: "F-90" });
    expect(conv.ok).toBe(true);
    expect(conv.invoice.sourceQuoteId).toBe("Q-9");
    expect(conv.quote.statut).toBe("converti");
  });
});
