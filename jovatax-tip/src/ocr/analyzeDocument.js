// @ts-check
import { extractTextFromFile } from "./extractText.js";
import { parseInvoiceText } from "./parseInvoice.js";
import { cloudOcrStatus } from "./cloudOcr.js";
import { DOCUMENT_SOURCE } from "./sources.js";
import { findExpenseDuplicate } from "./duplicates.js";
import { analyzeExpense } from "../engine/taxEngine.js";
import { journalEntries } from "../engine/engines/accountingEngine.js";

/**
 * Full real OCR pipeline: read file bytes → extract text → parse fields → confidence.
 * Cloud OCR is reported honestly as BLOCKED when no API key is configured.
 *
 * @param {ArrayBuffer|Uint8Array|Blob|File} file
 * @param {{ mimeType?: string, fileName?: string, existingExpenses?: any[], marginalRate?: number, profile?: any }} [ctx]
 */
export async function analyzeDocumentFile(file, ctx = {}) {
  const cloud = cloudOcrStatus();
  const extracted = await extractTextFromFile(file, {
    mimeType: ctx.mimeType,
    fileName: ctx.fileName,
  });
  const parsed = parseInvoiceText(extracted.text);
  const warnings = [...(extracted.warnings || []), ...(parsed.warnings || [])];
  if (cloud.status === "BLOCKED") {
    warnings.push(`OCR cloud : BLOCKED — ${cloud.reason}`);
  }

  const draft = {
    marchand: parsed.fields.supplier,
    invoiceNumber: parsed.fields.invoiceNumber,
    date: parsed.fields.date || new Date().toISOString().slice(0, 10),
    dueDate: parsed.fields.dueDate,
    ht: parsed.fields.ht,
    tva: parsed.fields.tva,
    tauxTva: parsed.fields.tauxTva ?? 21,
    ttc: parsed.fields.ttc,
    currency: parsed.fields.currency,
    vatNumber: parsed.fields.vatNumber,
    note: parsed.fields.description || "",
    lines: parsed.fields.lines,
    source: DOCUMENT_SOURCE.OCR,
    ocrConfidence: parsed.confidence,
    ocrMethod: extracted.method,
    ocrAmbiguous: parsed.ambiguous,
  };

  const dup = findExpenseDuplicate(
    {
      invoiceNumber: draft.invoiceNumber,
      marchand: draft.marchand,
      date: draft.date,
      ttc: draft.ttc,
    },
    ctx.existingExpenses || []
  );

  let enginePreview = null;
  if (draft.ttc != null && draft.ttc > 0) {
    const tvaAmt =
      draft.tva != null
        ? draft.tva
        : draft.tauxTva > 0
          ? draft.ttc - draft.ttc / (1 + draft.tauxTva / 100)
          : 0;
    const fiscal = analyzeExpense(
      {
        marchand: draft.marchand || "",
        note: draft.note,
        ttc: draft.ttc,
        tva: tvaAmt,
        tauxTva: draft.tauxTva,
        hasInvoice: true,
        date: draft.date,
      },
      { marginalRate: ctx.marginalRate, profile: ctx.profile }
    );
    const journal = journalEntries({
      kind: "purchase",
      ht: draft.ht ?? draft.ttc - tvaAmt,
      vat: tvaAmt,
    });
    enginePreview = {
      fiscal: fiscal.result,
      confidence: fiscal.confidence,
      journalEntries: journal.result,
    };
  }

  return {
    ok: Boolean(extracted.text && extracted.text.trim()),
    source: DOCUMENT_SOURCE.OCR,
    cloudOcr: cloud,
    extraction: {
      method: extracted.method,
      mimeType: extracted.mimeType,
      textLength: extracted.text.length,
      textPreview: extracted.text.slice(0, 500),
    },
    fields: parsed.fields,
    fieldConfidence: parsed.fieldConfidence,
    confidence: parsed.confidence,
    ambiguous: parsed.ambiguous,
    needsUserConfirmation: parsed.needsUserConfirmation || dup.isDuplicate,
    duplicate: dup,
    warnings,
    draft,
    enginePreview,
    /** Raw text kept for audit — not auto-accepted as accounting truth */
    rawText: extracted.text,
  };
}

/**
 * Build a persisted expense payload after explicit user confirmation.
 * Uncertain OCR never becomes accounting truth without this step.
 *
 * @param {{
 *   id: string,
 *   confirmed: {
 *     marchand: string,
 *     note?: string,
 *     date?: string,
 *     dueDate?: string|null,
 *     ttc: number,
 *     tauxTva: number,
 *     invoiceNumber?: string|null,
 *     vatNumber?: string|null,
 *     currency?: string,
 *     ht?: number|null,
 *     tva?: number|null,
 *   },
 *   ocr?: { confidence?: number, method?: string, ambiguous?: boolean, rawTextLength?: number }|null,
 *   source?: string,
 *   justificatif?: string|null,
 *   documentId?: string|null,
 *   marginalRate?: number,
 *   profile?: any,
 * }} input
 */
export function buildConfirmedExpense(input) {
  const c = input.confirmed;
  const taux = c.tauxTva ?? 21;
  const ttc = Number(c.ttc);
  const tva =
    c.tva != null
      ? Number(c.tva)
      : taux > 0
        ? ttc - ttc / (1 + taux / 100)
        : 0;
  const ht = c.ht != null ? Number(c.ht) : ttc - tva;
  const source = input.source || (input.ocr ? DOCUMENT_SOURCE.OCR : DOCUMENT_SOURCE.MANUAL);

  const fiscal = analyzeExpense(
    {
      marchand: c.marchand,
      note: c.note || "",
      ttc,
      tva,
      tauxTva: taux,
      hasInvoice: true,
      date: c.date,
    },
    { marginalRate: input.marginalRate, profile: input.profile }
  );
  const journal = journalEntries({
    kind: "purchase",
    ht,
    vat: tva,
  });

  return {
    id: input.id,
    marchand: c.marchand,
    note: c.note || "",
    date: (c.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
    dueDate: c.dueDate || null,
    ttc: round2(ttc),
    tva: round2(tva),
    ht: round2(ht),
    tauxTva: taux,
    currency: c.currency || "EUR",
    invoiceNumber: c.invoiceNumber || null,
    vatNumber: c.vatNumber || null,
    source,
    ocrConfidence: input.ocr?.confidence ?? null,
    ocrMethod: input.ocr?.method ?? null,
    ocrAmbiguous: input.ocr?.ambiguous ?? false,
    userConfirmed: true,
    confirmedAt: new Date().toISOString(),
    justificatif: input.justificatif || null,
    documentId: input.documentId || null,
    deduct: fiscal.result.fiscalRate,
    category: fiscal.result.category,
    accounting: {
      treatment: fiscal.result.treatment,
      category: fiscal.result.category,
      vatRecoverable: fiscal.result.vatRecoverable,
      deductibleAmount: fiscal.result.deductibleAmount,
      journalEntries: journal.result,
      linkedAt: new Date().toISOString(),
    },
    dataset: "user",
  };
}

/** @param {number} n */
function round2(n) {
  return Math.round(n * 100) / 100;
}
