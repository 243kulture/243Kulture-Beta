import { describe, it, expect } from "vitest";
import { createQuoteDraft, convertQuoteToInvoice, isAcceptedQuote } from "./quoteToInvoice.js";
import {
  acceptQuoteWithSignature,
  getLockedQuotePdf,
  getAcceptanceTrail,
  isUsableSignatureDataUrl,
  sha256Hex,
} from "./quoteAcceptance.js";

/** Tiny valid PNG data-URL (1×1) with enough base64 for the usability threshold. */
const SIG =
  "data:image/png;base64," +
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==" +
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

describe("quoteAcceptance — signature P0", () => {
  it("rejette data URL vide / invalide", () => {
    expect(isUsableSignatureDataUrl(null)).toBe(false);
    expect(isUsableSignatureDataUrl("data:image/png;base64,aa")).toBe(false);
    expect(isUsableSignatureDataUrl(SIG)).toBe(true);
  });

  it("accepte un devis Q-* avec tampon + hash + trail", async () => {
    const created = createQuoteDraft({
      id: "Q-1",
      client: "Atelier Nord",
      objet: "Mission",
      ht: 500,
      tva: 21,
    });
    expect(created.ok).toBe(true);

    const r = await acceptQuoteWithSignature(created.quote, {
      signerName: "Marie Dupont",
      signerEmail: "marie@example.com",
      signerUserId: "user-42",
      signatureDataUrl: SIG,
      acceptedAt: "2026-11-23T10:00:00.000Z",
      company: { name: "Jovatax Demo SPRL", vatNumber: "BE0123.456.789" },
    });

    expect(r.ok).toBe(true);
    expect(r.quote.statut).toBe("accepte");
    expect(isAcceptedQuote(r.quote)).toBe(true);
    expect(r.quote.pdfLocked).toBe(true);
    expect(r.quote.eidas).toBe(false);
    expect(r.quote.signatureMethod).toBe("handwritten_canvas");
    expect(r.quote.acceptedBy).toBe("Marie Dupont");
    expect(r.quote.pdfHash).toMatch(/^[a-f0-9]{64}$/);
    expect(r.pdf.hash).toBe(r.quote.pdfHash);
    expect(r.pdf.content.startsWith("%PDF")).toBe(true);
    expect(r.pdf.content).toContain("Marie Dupont");
    expect(r.pdf.content).toContain("2026-11-23");

    const trail = getAcceptanceTrail(r.quote);
    expect(trail).toMatchObject({
      quoteId: "Q-1",
      signerName: "Marie Dupont",
      signerUserId: "user-42",
      pdfHash: r.quote.pdfHash,
      signatureMethod: "handwritten_canvas",
      eidas: false,
      pdfLocked: true,
    });

    const locked = getLockedQuotePdf(r.quote);
    expect(locked.ok).toBe(true);
    expect(locked.hash).toBe(r.quote.pdfHash);
    expect(await sha256Hex(locked.content)).toBe(r.quote.pdfHash);
  });

  it("refuse double acceptation et conversion puis acceptation", async () => {
    const q = createQuoteDraft({ id: "Q-2", client: "X", ht: 10 }).quote;
    const first = await acceptQuoteWithSignature(q, {
      signerName: "A",
      signatureDataUrl: SIG,
    });
    expect(first.ok).toBe(true);
    const second = await acceptQuoteWithSignature(first.quote, {
      signerName: "B",
      signatureDataUrl: SIG,
    });
    expect(second.ok).toBe(false);
    expect(second.reason).toBe("ALREADY_ACCEPTED");

    const open = createQuoteDraft({ id: "Q-3", client: "Y", ht: 20 }).quote;
    const conv = convertQuoteToInvoice(open, { invoiceId: "F-1" });
    const afterConv = await acceptQuoteWithSignature(conv.quote, {
      signerName: "C",
      signatureDataUrl: SIG,
    });
    expect(afterConv.ok).toBe(false);
    expect(afterConv.reason).toBe("ALREADY_CONVERTED");
  });

  it("refuse sans nom ou sans signature", async () => {
    const q = createQuoteDraft({ id: "Q-4", client: "Z", ht: 30 }).quote;
    const noName = await acceptQuoteWithSignature(q, {
      signerName: "  ",
      signatureDataUrl: SIG,
    });
    expect(noName.ok).toBe(false);
    expect(noName.reason).toBe("MISSING_SIGNER");

    const noSig = await acceptQuoteWithSignature(q, {
      signerName: "Ok",
      signatureDataUrl: "not-a-data-url",
    });
    expect(noSig.ok).toBe(false);
    expect(noSig.reason).toBe("MISSING_SIGNATURE");
  });

  it("conversion reste possible depuis devis accepté", async () => {
    const q = createQuoteDraft({ id: "Q-5", client: "Studio", ht: 100 }).quote;
    const acc = await acceptQuoteWithSignature(q, {
      signerName: "Sam",
      signatureDataUrl: SIG,
    });
    const conv = convertQuoteToInvoice(acc.quote, { invoiceId: "F-50" });
    expect(conv.ok).toBe(true);
    expect(conv.invoice.sourceQuoteId).toBe("Q-5");
    expect(conv.quote.statut).toBe("converti");
  });

  it("n'invente pas de signature eIDAS ni de statut sent", async () => {
    const q = createQuoteDraft({ id: "Q-6", client: "W", ht: 40 }).quote;
    const r = await acceptQuoteWithSignature(q, {
      signerName: "Pat",
      signatureDataUrl: SIG,
    });
    expect(r.quote.eidas).toBe(false);
    expect(r.quote.signatureMethod).toBe("handwritten_canvas");
    expect(r.quote.statut).toBe("accepte");
    expect(r.quote.statut).not.toMatch(/sent|envoy/i);
    // Honest disclaimer in PDF is OK; must not claim a qualified eIDAS provider.
    expect(r.pdf.content).toMatch(/pas eIDAS/i);
    expect(r.pdf.content).not.toMatch(/signature électronique qualifiée fournie|eIDAS provider/i);
  });

  it("Free/Starter : acceptation simple sans canvas", async () => {
    const q = createQuoteDraft({ id: "Q-7", client: "Free Co", ht: 50 }).quote;
    const r = await acceptQuoteWithSignature(q, {
      signerName: "Alex",
      plan: "essentiel",
      mode: "simple",
    });
    expect(r.ok).toBe(true);
    expect(r.mode).toBe("simple");
    expect(r.quote.signatureMethod).toBe("simple_accept");
    expect(r.quote.signatureDataUrl).toBeNull();
    expect(r.quote.pdfLocked).toBe(true);
  });
});
