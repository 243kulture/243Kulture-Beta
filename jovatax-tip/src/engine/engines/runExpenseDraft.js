// @ts-check
/**
 * P0 — Helper UI Dépenses → prepareDraftJournalEntry.
 * In-process only. Pas de ledger, pas d'Edge, pas de LLM.
 */
import { prepareDraftJournalEntry } from "./draftJournal.js";
import { canAcceptDraft, presentGates } from "./gateMessages.js";

/**
 * Refuse une acceptation si les lignes UI ne correspondent plus au run moteur.
 * E-JE-14 — pas de mutation hors engineRunId.
 *
 * @param {{
 *   engineRunId?: string|null,
 *   boundAmounts?: Array<{ engineRunId?: string, key?: string, value?: number }>,
 *   lines?: Array<{ account?: string, debit?: number, credit?: number }>,
 * }} draftResult
 * @param {{
 *   engineRunId?: string|null,
 *   lines?: Array<{ account?: string, debit?: number, credit?: number }>,
 *   boundAmounts?: Array<{ engineRunId?: string, key?: string, value?: number }>,
 * }} uiSnapshot
 */
export function assertDraftUiBound(draftResult, uiSnapshot = {}) {
  const runId = draftResult?.engineRunId;
  if (!runId) {
    return { ok: false, reason: "MISSING_ENGINE_RUN_ID" };
  }
  if (uiSnapshot.engineRunId && uiSnapshot.engineRunId !== runId) {
    return { ok: false, reason: "ENGINE_RUN_MISMATCH" };
  }
  const draftLines = draftResult.lines || [];
  const uiLines = uiSnapshot.lines;
  if (uiLines) {
    if (uiLines.length !== draftLines.length) {
      return { ok: false, reason: "LINES_MUTATED" };
    }
    for (let i = 0; i < draftLines.length; i++) {
      const a = draftLines[i];
      const b = uiLines[i];
      if (
        String(a.account || "") !== String(b.account || "") ||
        Number(a.debit || 0) !== Number(b.debit || 0) ||
        Number(a.credit || 0) !== Number(b.credit || 0)
      ) {
        return { ok: false, reason: "LINES_MUTATED" };
      }
    }
  }
  const amounts = draftResult.boundAmounts || [];
  if (amounts.some((a) => a.engineRunId !== runId)) {
    return { ok: false, reason: "BOUND_AMOUNT_ORPHAN" };
  }
  if (uiSnapshot.boundAmounts) {
    for (const a of uiSnapshot.boundAmounts) {
      if (a.engineRunId !== runId) {
        return { ok: false, reason: "BOUND_AMOUNT_ORPHAN" };
      }
    }
  }
  return { ok: true, reason: null };
}

/**
 * Prépare un draft d'écriture pour une dépense confirmée (champs UI).
 *
 * @param {{
 *   confirmed: {
 *     marchand?: string,
 *     note?: string,
 *     description?: string,
 *     date?: string,
 *     ttc: number,
 *     ht?: number|null,
 *     tva?: number|null,
 *     tauxTva?: number,
 *     invoiceNumber?: string|null,
 *     vatNumber?: string|null,
 *     category?: string,
 *     usagePro?: number,
 *     hasInvoice?: boolean,
 *   },
 *   documentId?: string|null,
 *   ocrConfidence?: number|null,
 *   ocrAmbiguous?: boolean,
 *   fileHash?: string|null,
 *   seenFileHashes?: string[],
 *   existingExpenses?: any[],
 *   postedKeys?: Set<string>|string[],
 *   marginalRate?: number,
 *   profile?: any,
 * }} input
 * @param {{ taxYear?: number }} [opts]
 */
export function runExpenseDraft(input, opts = {}) {
  /** @type {NonNullable<typeof input.confirmed>} */
  const c = input.confirmed || /** @type {any} */ ({});
  const engine = prepareDraftJournalEntry(
    {
      document: {
        marchand: c.marchand,
        note: c.note,
        description: c.description || c.note,
        date: c.date,
        ttc: c.ttc,
        ht: c.ht,
        tva: c.tva,
        tauxTva: c.tauxTva,
        invoiceNumber: c.invoiceNumber,
        vatNumber: c.vatNumber,
        category: c.category,
        usagePro: c.usagePro ?? 1,
        hasInvoice: c.hasInvoice !== false,
        ocrAmbiguous: input.ocrAmbiguous,
      },
      documentId: input.documentId || null,
      ocrConfidence: input.ocrConfidence ?? null,
      ocrAmbiguous: input.ocrAmbiguous === true,
      fileHash: input.fileHash || null,
      seenFileHashes: input.seenFileHashes || [],
      existingExpenses: input.existingExpenses || [],
      postedKeys: input.postedKeys || [],
      marginalRate: input.marginalRate,
      profile: input.profile,
      kind: "purchase",
      enclosedAutoPost: false,
    },
    opts
  );

  const result = engine.result;
  const presentedGates = presentGates(result.gateResults || []);
  const accept = canAcceptDraft(result);

  return {
    ...engine,
    presentedGates,
    accept,
    /** Snapshot JSON sûr pour jovatax_expenses.payload (≠ ledger). */
    snapshot: buildDraftSnapshot(result),
  };
}

/**
 * @param {Record<string, any>} result
 */
export function buildDraftSnapshot(result) {
  if (!result) return null;
  return {
    status: result.status || "DRAFT",
    engineRunId: result.engineRunId || null,
    businessKey: result.businessKey || null,
    documentId: result.documentId || null,
    lines: result.lines || [],
    boundAmounts: result.boundAmounts || [],
    gateResults: result.gateResults || [],
    category: result.category || null,
    balance: result.balance || null,
    confirmRequired: true,
    enclosedAutoPostActive: false,
    postingId: null,
    ledgerPersisted: false,
    acceptedAt: null,
    proposedAt: new Date().toISOString(),
  };
}

/**
 * Marque un snapshot comme accepté en brouillon (toujours non posté).
 * @param {ReturnType<typeof buildDraftSnapshot>} snapshot
 */
export function markDraftAccepted(snapshot) {
  if (!snapshot) return null;
  return {
    ...snapshot,
    status: "DRAFT",
    acceptedAt: new Date().toISOString(),
    postingId: null,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
    confirmRequired: true,
  };
}

/**
 * Exception P0 : gate fail hors G9, ou warning Check.
 * @param {{ gateResults?: Array<{ id: string, pass?: boolean }>, status?: string }} draftResult
 * @param {Array<{ severity?: string }>} [checkFlags]
 */
export function isDraftException(draftResult, checkFlags = []) {
  const gates = draftResult?.gateResults || [];
  const gateFail = gates.some((g) => !g.pass && g.id !== "G9");
  const warn = (checkFlags || []).some((f) => f.severity === "warning");
  return gateFail || warn;
}
