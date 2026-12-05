import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseInvoiceText } from "./parseInvoice.js";
import { extractTextFromFile } from "./extractText.js";
import { analyzeDocumentFile, buildConfirmedExpense } from "./analyzeDocument.js";
import { findExpenseDuplicate } from "./duplicates.js";
import { cloudOcrStatus } from "./cloudOcr.js";
import { DOCUMENT_SOURCE } from "./sources.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURE_PDF = join(__dirname, "fixtures/sample-invoice-be.pdf");
const FIXTURE_TXT = join(__dirname, "fixtures/sample-invoice-be.txt");

describe("OCR local — parseInvoiceText", () => {
  it("extrait les champs d'une facture BE réaliste (texte)", () => {
    const text = readFileSync(FIXTURE_TXT, "utf8");
    const p = parseInvoiceText(text);
    expect(p.fields.supplier).toMatch(/BUREAUPLUS/i);
    expect(p.fields.invoiceNumber).toBe("FAC-2026-0847");
    expect(p.fields.date).toBe("2026-03-15");
    expect(p.fields.dueDate).toBe("2026-04-14");
    expect(p.fields.ht).toBe(100);
    expect(p.fields.tva).toBe(21);
    expect(p.fields.tauxTva).toBe(21);
    expect(p.fields.ttc).toBe(121);
    expect(p.fields.currency).toBe("EUR");
    expect(p.fields.vatNumber).toBe("BE0123.456.789");
    expect(p.confidence).toBeGreaterThan(0.7);
    expect(typeof p.needsUserConfirmation).toBe("boolean");
  });

  it("ne invente pas de montants sur texte vide", () => {
    const p = parseInvoiceText("");
    expect(p.fields.ttc).toBeNull();
    expect(p.fields.supplier).toBeNull();
    expect(p.confidence).toBeLessThan(0.3);
    expect(p.needsUserConfirmation).toBe(true);
  });
});

describe("OCR local — PDF réel (pdf.js lit les bytes)", () => {
  it("extrait le texte du fixture sample-invoice-be.pdf puis parse", async () => {
    const bytes = readFileSync(FIXTURE_PDF);
    const extracted = await extractTextFromFile(bytes, {
      mimeType: "application/pdf",
      fileName: "sample-invoice-be.pdf",
    });
    expect(extracted.method).toBe("pdfjs");
    expect(extracted.text).toMatch(/BUREAUPLUS/);
    expect(extracted.text).toMatch(/FAC-2026-0847/);
    expect(extracted.text).toMatch(/121\.00/);

    const analysis = await analyzeDocumentFile(bytes, {
      mimeType: "application/pdf",
      fileName: "sample-invoice-be.pdf",
      existingExpenses: [],
      marginalRate: 0.4,
    });
    expect(analysis.ok).toBe(true);
    expect(analysis.source).toBe(DOCUMENT_SOURCE.OCR);
    expect(analysis.fields.supplier).toMatch(/BUREAUPLUS/i);
    expect(analysis.fields.ttc).toBe(121);
    expect(analysis.confidence).toBeGreaterThan(0.7);
    expect(analysis.enginePreview?.fiscal?.vatRecoverable).toBeGreaterThan(0);
    expect(analysis.cloudOcr.status).toBe("BLOCKED");
  });
});

describe("OCR — doublons et confirmation", () => {
  it("détecte n° + fournisseur + date + montant", () => {
    const dup = findExpenseDuplicate(
      { invoiceNumber: "FAC-2026-0847", marchand: "BUREAUPLUS SPRL", date: "2026-03-15", ttc: 121 },
      [{ id: "D-1", invoiceNumber: "FAC-2026-0847", marchand: "BureauPlus SPRL", date: "2026-03-15", ttc: 121 }]
    );
    expect(dup.isDuplicate).toBe(true);
  });

  it("buildConfirmedExpense lie moteurs + source OCR", () => {
    const exp = buildConfirmedExpense({
      id: "D-99",
      source: DOCUMENT_SOURCE.OCR,
      ocr: { confidence: 0.95, method: "pdfjs", ambiguous: false },
      justificatif: "user/expenses/D-99/sample.pdf",
      documentId: "X-1",
      marginalRate: 0.4,
      confirmed: {
        marchand: "BUREAUPLUS SPRL",
        note: "Abonnement logiciel comptable",
        date: "2026-03-15",
        dueDate: "2026-04-14",
        ttc: 121,
        tauxTva: 21,
        invoiceNumber: "FAC-2026-0847",
        vatNumber: "BE0123.456.789",
        ht: 100,
        tva: 21,
      },
    });
    expect(exp.userConfirmed).toBe(true);
    expect(exp.source).toBe("OCR");
    expect(exp.ocrConfidence).toBe(0.95);
    expect(exp.accounting.journalEntries?.length).toBeGreaterThan(0);
    expect(exp.accounting.vatRecoverable).toBeGreaterThan(0);
    expect(exp.documentId).toBe("X-1");
  });
});

describe("OCR cloud", () => {
  it("signale BLOCKED sans clé API (pas de succès fictif)", () => {
    const s = cloudOcrStatus();
    expect(s.status).toBe("BLOCKED");
    expect(s.provider).toBeNull();
  });
});
