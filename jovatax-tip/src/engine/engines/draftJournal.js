// @ts-check
/**
 * A4 draft journal — préparation d'écritures (status DRAFT only).
 * Réutilise AccountingEngine / VATEngine / TaxEngine / OCR / A3 binder discipline.
 * N'active PAS : POSTED auto, ledger SQL prod, enclosed auto-post.
 */
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";
import { journalEntries, classifyPurchase } from "./accountingEngine.js";
import { expenseVat } from "./vatEngine.js";
import { analyzeExpense } from "../taxEngine.js";
import { evaluateGates } from "./gateEngine.js";
import { assertBalanced } from "./assertBalanced.js";
import { stampDraftLine, ACTIVE_CHART_DEFAULT } from "../pcmn/resolveChart.js";

/**
 * Prépare un brouillon d'écriture d'achat à partir d'un document (OCR confirmé ou saisie).
 *
 * @param {{
 *   document: {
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
 *     ocrAmbiguous?: boolean,
 *   },
 *   documentId?: string|null,
 *   ocrConfidence?: number|null,
 *   ocrAmbiguous?: boolean,
 *   fileHash?: string|null,
 *   seenFileHashes?: string[],
 *   existingExpenses?: any[],
 *   enclosedAutoPost?: boolean,
 *   enclosedCategoryAllowlist?: string[],
 *   postedKeys?: Set<string>|string[],
 *   marginalRate?: number,
 *   profile?: any,
 *   kind?: "purchase"|"sale",
 * }} input
 * @param {{ taxYear?: number }} [opts]
 */
export function prepareDraftJournalEntry(input, opts = {}) {
  const run = createRun("DraftJournal.prepare", input, opts);
  /** @type {Record<string, any>} */
  const doc = Object.assign({}, input.document);
  const kind = input.kind || "purchase";

  if (!(Number(doc.ttc) > 0)) {
    run.raise("MISSING_INFORMATION", "Montant TTC manquant pour préparer l'écriture.");
    return run.finish({
      status: "DRAFT",
      ok: false,
      reason: "MISSING_TTC",
      lines: [],
      gateResults: [],
      confirmRequired: true,
      enclosedAutoPostActive: false,
    });
  }

  const taux = doc.tauxTva ?? 21;
  const ttc = Number(doc.ttc);
  const tva =
    doc.tva != null
      ? Number(doc.tva)
      : taux > 0
        ? round2(ttc - ttc / (1 + taux / 100))
        : 0;
  const ht = doc.ht != null ? Number(doc.ht) : round2(ttc - tva);
  const description = doc.description || doc.note || doc.marchand || "";

  // Moteurs existants uniquement — pas de second moteur.
  const fiscal =
    kind === "purchase"
      ? analyzeExpense(
          {
            marchand: doc.marchand || "",
            note: description,
            ttc,
            tva,
            tauxTva: taux,
            hasInvoice: doc.hasInvoice !== false,
            date: doc.date,
            usagePro: doc.usagePro,
          },
          { marginalRate: input.marginalRate, profile: input.profile, ...opts }
        )
      : null;

  const classify =
    kind === "purchase"
      ? classifyPurchase(
          {
            description,
            amount: ttc,
            amountIncludesVat: true,
            tauxTva: taux,
            usagePro: doc.usagePro ?? 1,
            category: doc.category || fiscal?.result?.category,
            hasInvoice: doc.hasInvoice !== false,
            marginalRate: input.marginalRate,
          },
          opts
        )
      : null;

  const vat = expenseVat(
    {
      ttc,
      tva,
      tauxTva: taux,
      categorie: doc.category || description,
      hasInvoice: doc.hasInvoice !== false,
      usagePro: doc.usagePro ?? 1,
    },
    opts
  );

  const account =
    classify?.result?.account ||
    (kind === "sale" ? undefined : undefined);

  const journal = journalEntries(
    kind === "sale"
      ? { kind: "sale", ht, vat: tva }
      : {
          kind: "purchase",
          ht,
          vat: vat.result?.deductible ?? tva,
          nonDeductibleVat: round2(tva - (vat.result?.deductible ?? tva)),
          account,
        },
    opts
  );

  const chartVersionId = /** @type {any} */ (input).chartVersionId || /** @type {any} */ (opts).chartVersionId || ACTIVE_CHART_DEFAULT;
  const lines = (journal.result || []).map((l) => stampDraftLine({ ...l }, { versionId: chartVersionId }));
  const balance = assertBalanced(lines);

  const gates = evaluateGates(
    {
      document: {
        ...doc,
        ht,
        tva,
        ttc,
        tauxTva: taux,
        category: classify?.result?.category || fiscal?.result?.category || doc.category,
      },
      lines,
      chartVersionId,
      ocrConfidence: input.ocrConfidence ?? null,
      ocrAmbiguous: input.ocrAmbiguous ?? doc.ocrAmbiguous ?? false,
      engineRunId: journal.traceId,
      documentId: input.documentId || null,
      fileHash: input.fileHash || null,
      seenFileHashes: input.seenFileHashes || [],
      existingExpenses: input.existingExpenses || [],
      enclosedAutoPost: input.enclosedAutoPost === true,
      enclosedCategoryAllowlist: input.enclosedCategoryAllowlist,
      postedKeys: input.postedKeys,
      fiscal: classify?.result || fiscal?.result,
      vat,
    },
    opts
  );

  // Binder discipline A3 : montants liés à engineRunId du run journal.
  const boundAmounts = [
    { engineRunId: journal.traceId, key: "ht", value: ht, currency: "EUR" },
    { engineRunId: journal.traceId, key: "vat", value: tva, currency: "EUR" },
    { engineRunId: journal.traceId, key: "ttc", value: ttc, currency: "EUR" },
  ];

  run.absorb(journal);
  if (classify) run.absorb(classify);
  if (fiscal) run.absorb(fiscal);
  run.absorb(vat);
  run.absorb(gates);

  return run.finish({
    status: "DRAFT", // jamais POSTED ici
    ok: balance.ok,
    confirmRequired: true, // A4 draft : confirm humain obligatoire
    enclosedAutoPostActive: false,
    enclosedReady: gates.result.enclosedReady,
    lines,
    balance,
    chart_version_id: chartVersionId,
    gateResults: gates.result.gateResults,
    businessKey: gates.result.businessKey,
    category: gates.result.category,
    engineRunId: journal.traceId,
    documentId: input.documentId || null,
    boundAmounts,
    fiscal: fiscal?.result || null,
    classify: classify?.result || null,
    vat: vat.result || null,
    /** Pas de postingId — ledger non activé. */
    postingId: null,
    ledgerPersisted: false,
  });
}

export { assertBalanced } from "./assertBalanced.js";
export { evaluateGates, businessPostingKey } from "./gateEngine.js";
