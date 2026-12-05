// @ts-check
/**
 * C3 — Invoice OCR/photo/PDF batch → extract → category → chart → DRAFT.
 * Uses AccountingEngine + GateEngine. No invent. No auto-validate. No auto-POSTED.
 * Mock OCR when no API key (honest BLOCKED cloud + local/mock extract).
 */
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";
import { cloudOcrStatus } from "../../ocr/cloudOcr.js";
import { findExpenseDuplicate } from "../../ocr/duplicates.js";
import { parseInvoiceText } from "../../ocr/parseInvoice.js";
import { detectCategory } from "./accountingEngine.js";
import { prepareDraftJournalEntry } from "./draftJournal.js";
import {
  mapCategoryToAccountVersioned,
  allowedAccountsForChart,
  ACTIVE_CHART_DEFAULT,
} from "../pcmn/resolveChart.js";
import { resolveCompanyChart } from "../pcmn/companyChart.js";
import { assertCatalogFeature } from "../../billing/featureAccess.js";

/**
 * Mock OCR extract for tip when cloud key absent — deterministic fixture parser.
 * Never invents amounts beyond what text contains.
 * @param {string} text
 * @param {{ fileName?: string }} [meta]
 */
export function mockOcrExtract(text, meta = {}) {
  const cloud = cloudOcrStatus();
  const parsed = parseInvoiceText(text || "");
  return {
    method: cloud.status === "AVAILABLE" ? cloud.provider : "mock_ocr",
    cloudStatus: cloud.status,
    cloudReason: cloud.reason,
    text: text || "",
    fileName: meta.fileName || null,
    fields: parsed.fields,
    confidence: cloud.status === "AVAILABLE" ? parsed.confidence : Math.min(parsed.confidence || 0.5, 0.75),
    ambiguous: parsed.ambiguous || cloud.status === "BLOCKED",
    warnings: [
      ...(parsed.warnings || []),
      cloud.status === "BLOCKED"
        ? `OCR cloud BLOCKED — mock/local extract utilisé. ${cloud.reason || ""}`
        : null,
    ].filter(Boolean),
  };
}

/**
 * Process one invoice-like document into a DRAFT journal (never POSTED).
 * @param {{
 *   text?: string,
 *   fileName?: string,
 *   mimeType?: string,
 *   document?: Record<string, any>,
 *   companyId?: string,
 *   plan?: string,
 *   chartVersionId?: string,
 *   existingExpenses?: any[],
 *   seenFileHashes?: string[],
 *   fileHash?: string,
 *   customAccountCode?: string|null,
 *   usagePro?: number,
 *   marginalRate?: number,
 * }} input
 */
export function processInvoiceToDraft(input = {}, opts = {}) {
  const run = createRun("InvoiceBatch.processOne", input, opts);
  const chartVersionId = input.chartVersionId || ACTIVE_CHART_DEFAULT;

  // EXISTING catalog: invoice_understanding (Standard+) — Free essentials only.
  const planGate = assertCatalogFeature("invoice_ocr_batch", {
    plan: input.plan,
    profileRow: input.profileRow,
    serverPlan: input.serverPlan,
  });
  if (!planGate.ok) {
    return run.finish({
      status: "DRAFT",
      ok: false,
      reason: planGate.reason,
      message: planGate.message,
      catalogFeature: planGate.catalogFeature,
      minPlan: planGate.minPlan,
      confirmRequired: true,
      autoValidated: false,
      ledgerPersisted: false,
      enclosedAutoPostActive: false,
      lines: [],
    });
  }

  const ocr =
    input.document && input.document.ttc != null
      ? null
      : mockOcrExtract(input.text || "", { fileName: input.fileName });

  /** @type {Record<string, any>} */
  const doc = input.document
    ? { ...input.document }
    : {
        marchand: ocr?.fields?.supplier || null,
        invoiceNumber: ocr?.fields?.invoiceNumber || null,
        date: ocr?.fields?.date || null,
        ht: ocr?.fields?.ht ?? null,
        tva: ocr?.fields?.tva ?? null,
        tauxTva: ocr?.fields?.tauxTva ?? 21,
        ttc: ocr?.fields?.ttc ?? null,
        vatNumber: ocr?.fields?.vatNumber || null,
        note: ocr?.fields?.description || input.fileName || "",
        description: ocr?.fields?.description || "",
        ocrAmbiguous: ocr?.ambiguous,
      };

  if (!(Number(doc.ttc) > 0)) {
    run.raise("MISSING_INFORMATION", "TTC manquant — pas d'écriture inventée.");
    return run.finish({
      status: "DRAFT",
      ok: false,
      reason: "MISSING_TTC",
      confirmRequired: true,
      autoValidated: false,
      ledgerPersisted: false,
      enclosedAutoPostActive: false,
      ocr,
      lines: [],
    });
  }

  const dup = findExpenseDuplicate(
    {
      invoiceNumber: doc.invoiceNumber,
      marchand: doc.marchand,
      date: doc.date,
      ttc: doc.ttc,
    },
    input.existingExpenses || []
  );
  if (dup.isDuplicate) {
    return run.finish({
      status: "DRAFT",
      ok: false,
      reason: "DUPLICATE",
      duplicate: dup,
      confirmRequired: true,
      autoValidated: false,
      ledgerPersisted: false,
      enclosedAutoPostActive: false,
      ocr,
      lines: [],
    });
  }

  const cat =
    doc.category ||
    detectCategory(`${doc.note || ""} ${doc.description || ""} ${doc.marchand || ""}`).category;

  const mapped = mapCategoryToAccountVersioned(cat, {
    treatment: "charge",
    versionId: chartVersionId,
  });

  if (mapped.status === "ACCOUNTANT_REQUIRED" || mapped.status === "MISSING") {
    return run.finish({
      status: "DRAFT",
      ok: false,
      reason: mapped.gate?.code || mapped.status,
      gate: mapped.gate,
      category: cat,
      chartVersionId,
      confirmRequired: true,
      autoValidated: false,
      ledgerPersisted: false,
      enclosedAutoPostActive: false,
      ocr,
      lines: [],
      honesty: "Mapping ambigu — validation comptable humaine ; aucun compte inventé.",
    });
  }

  let account = input.customAccountCode || mapped.account;
  if (input.companyId && input.customAccountCode) {
    const companyChart = resolveCompanyChart({
      companyId: input.companyId,
      plan: input.plan,
      baseChartVersionId: chartVersionId,
    });
    if (!companyChart.allowlist.includes(String(input.customAccountCode))) {
      return run.finish({
        status: "DRAFT",
        ok: false,
        reason: "CUSTOM_ACCOUNT_NOT_IN_PLAN",
        confirmRequired: true,
        autoValidated: false,
        lines: [],
      });
    }
    account = input.customAccountCode;
  }

  const draft = prepareDraftJournalEntry(
    {
      document: { ...doc, category: cat },
      documentId: input.fileName || null,
      ocrConfidence: ocr?.confidence ?? input.document?.ocrConfidence ?? null,
      ocrAmbiguous: ocr?.ambiguous ?? doc.ocrAmbiguous ?? false,
      fileHash: input.fileHash || null,
      seenFileHashes: input.seenFileHashes || [],
      existingExpenses: input.existingExpenses || [],
      enclosedAutoPost: false,
      marginalRate: input.marginalRate,
      kind: "purchase",
    },
    opts
  );

  // Override account on lines if custom / mapped, stamp chart version
  const allowlist = input.companyId
    ? resolveCompanyChart({
        companyId: input.companyId,
        plan: input.plan,
        baseChartVersionId: chartVersionId,
      }).allowlist
    : allowedAccountsForChart(chartVersionId);

  const lines = (draft.result?.lines || []).map((l) => {
    const acc = l.account && String(l.account).startsWith("61") && account ? account : l.account;
    return {
      ...l,
      account: acc || l.account,
      chart_version_id: chartVersionId,
      pcmn_source: chartVersionId,
      status: "DRAFT",
    };
  });

  run.absorb(draft);
  return run.finish({
    status: "DRAFT",
    ok: draft.result?.ok === true,
    confirmRequired: true,
    autoValidated: false,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
    postingId: null,
    category: cat,
    account,
    chartVersionId,
    mapping: mapped,
    lines,
    gateResults: draft.result?.gateResults || [],
    balance: draft.result?.balance || null,
    ocr,
    allowedAccounts: allowlist,
    businessKey: draft.result?.businessKey || null,
  });
}

/**
 * Batch process. Each item independent; failures don't invent fallbacks.
 * @param {{
 *   items: Array<{ text?: string, fileName?: string, document?: any, fileHash?: string }>,
 *   companyId?: string,
 *   plan?: string,
 *   chartVersionId?: string,
 *   existingExpenses?: any[],
 * }} input
 */
export function processInvoiceBatch(input = {}, opts = {}) {
  const run = createRun("InvoiceBatch.processBatch", input, opts);
  const planGate = assertCatalogFeature("invoice_ocr_batch", {
    plan: input.plan,
    profileRow: input.profileRow,
    serverPlan: input.serverPlan,
  });
  if (!planGate.ok) {
    return run.finish({
      status: "DRAFT",
      ok: false,
      reason: planGate.reason,
      message: planGate.message,
      catalogFeature: planGate.catalogFeature,
      autoValidated: false,
      enclosedAutoPostActive: false,
      ledgerPersisted: false,
      total: 0,
      okCount: 0,
      failCount: 0,
      results: [],
    });
  }

  const seen = [];
  const existing = [...(input.existingExpenses || [])];
  /** @type {any[]} */
  const results = [];

  for (const item of input.items || []) {
    const one = processInvoiceToDraft(
      {
        ...item,
        companyId: input.companyId,
        plan: input.plan,
        profileRow: input.profileRow,
        serverPlan: input.serverPlan,
        chartVersionId: input.chartVersionId,
        existingExpenses: existing,
        seenFileHashes: seen,
      },
      opts
    );
    results.push(one.result);
    if (item.fileHash) seen.push(item.fileHash);
    // Feed successful extracts into dup detection for rest of batch
    if (one.result?.ok && one.result?.lines?.length) {
      existing.push({
        invoiceNumber: item.document?.invoiceNumber,
        marchand: item.document?.marchand,
        date: item.document?.date,
        ttc: item.document?.ttc,
      });
    }
  }

  const okCount = results.filter((r) => r?.ok).length;
  return run.finish({
    status: "DRAFT",
    autoValidated: false,
    enclosedAutoPostActive: false,
    ledgerPersisted: false,
    total: results.length,
    okCount,
    failCount: results.length - okCount,
    results,
  });
}

export { round2 };
