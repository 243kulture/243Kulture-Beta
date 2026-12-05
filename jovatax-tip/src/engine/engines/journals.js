// @ts-check
/**
 * Journaux d'achat / de vente — AccountingEngine + PCMN simplifié.
 * Sorties DRAFT par défaut ; pas de POSTED auto.
 */
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";
import { journalEntries } from "./accountingEngine.js";
import { invoiceVat, expenseVat } from "./vatEngine.js";
import { assertBalanced } from "./assertBalanced.js";
import { enrichJournalLine, mapCategoryToAccount, PCMN_SOURCE } from "../pcmn/simplifiedCatalog.js";
import { buildVatAccountContext } from "../pcmn/vatContext.js";
import { stampDraftLine, ACTIVE_CHART_DEFAULT } from "../pcmn/resolveChart.js";

/**
 * @param {{
 *   date: string,
 *   reference: string,
 *   ht: number,
 *   tva?: number,
 *   tauxTva?: number,
 *   account?: string,
 *   label?: string,
 *   type?: "standard"|"credit_note",
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   hasVatNumber?: boolean,
 *   chartVersionId?: string,
 * }} input
 */
export function buildSalesJournalEntry(input, opts = {}) {
  const run = createRun("Journals.sales", input, opts);
  const vatCtx = buildVatAccountContext(input);
  const htAbs = Math.abs(Number(input.ht) || 0);
  const rate = vatCtx.vatAccountsActive ? (input.tauxTva ?? 21) : 0;
  const type = input.type || "standard";
  const vatRun = invoiceVat(
    { ht: htAbs, tauxTva: rate, type: type === "credit_note" ? "credit_note" : "standard" },
    opts
  );
  run.absorb(vatRun);
  let vat = vatCtx.vatAccountsActive
    ? Math.abs(Number(input.tva ?? vatRun.result?.vat ?? 0))
    : 0;
  let ht = htAbs;
  if (type === "credit_note") {
    ht = -htAbs;
    vat = -vat;
  }
  const journal = journalEntries(
    {
      kind: "sale",
      ht: Math.abs(ht),
      vat: Math.abs(vat),
      vatRegime: vatCtx.vatRegime,
      vatExempt: vatCtx.vatExempt,
      chargesVat: vatCtx.chargesVat,
      deductsVat: vatCtx.deductsVat,
      hasVatNumber: vatCtx.hasVatNumber,
    },
    opts
  );
  run.absorb(journal);
  const chartVersionId = /** @type {any} */ (opts).chartVersionId || input.chartVersionId || ACTIVE_CHART_DEFAULT;
  let lines = (journal.result || []).map((l) =>
    stampDraftLine(enrichJournalLine({ ...l }), { versionId: chartVersionId })
  );
  if (type === "credit_note") {
    lines = lines.map((l) => ({
      ...l,
      debit: l.credit,
      credit: l.debit,
    }));
  }
  const balance = assertBalanced(lines);
  return run.finish({
    status: "DRAFT",
    journal: "sales",
    date: input.date,
    reference: input.reference,
    label: input.label || "",
    lines,
    balance,
    chart_version_id: chartVersionId,
    ht,
    vat,
    postingId: null,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
    vatAccountsActive: vatCtx.vatAccountsActive,
    pcmnSource: PCMN_SOURCE.id,
    honesty: "Écriture de vente DRAFT — non postée.",
    vatRunId: vatRun.id || null,
    engineRunId: journal.traceId || run.id,
  });
}

/**
 * @param {{
 *   date: string,
 *   reference: string,
 *   ht: number,
 *   tva?: number,
 *   tauxTva?: number,
 *   ttc?: number,
 *   account?: string,
 *   label?: string,
 *   usagePro?: number,
 *   hasInvoice?: boolean,
 *   category?: string,
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   hasVatNumber?: boolean,
 * }} input
 */
export function buildPurchaseJournalEntry(input, opts = {}) {
  const run = createRun("Journals.purchase", input, opts);
  const vatCtx = buildVatAccountContext(input);
  const taux = vatCtx.vatAccountsActive ? (input.tauxTva ?? 21) : 0;
  const ttc = input.ttc != null ? Number(input.ttc) : null;
  let ht = Number(input.ht);
  let tva = input.tva != null ? Number(input.tva) : null;
  if ((!ht || !Number.isFinite(ht)) && ttc != null) {
    if (vatCtx.vatAccountsActive) {
      const vatR = expenseVat(
        {
          ttc,
          tauxTva: taux,
          categorie: input.category || input.label || "",
          hasInvoice: input.hasInvoice !== false,
          usagePro: input.usagePro ?? 1,
        },
        opts
      );
      run.absorb(vatR);
      ht = round2(ttc - (vatR.result?.vat ?? 0));
      tva = vatR.result?.deductible ?? vatR.result?.vat ?? 0;
    } else {
      ht = round2(ttc);
      tva = 0;
    }
  }
  ht = Math.abs(ht || 0);
  tva = vatCtx.vatAccountsActive
    ? Math.abs(tva ?? round2(ht * (taux / 100)))
    : 0;
  const account =
    input.account ||
    mapCategoryToAccount(input.category || "autre", { treatment: "charge" }) ||
    undefined;
  const journal = journalEntries(
    {
      kind: "purchase",
      ht,
      vat: tva,
      account,
      vatRegime: vatCtx.vatRegime,
      vatExempt: vatCtx.vatExempt,
      chargesVat: vatCtx.chargesVat,
      deductsVat: vatCtx.deductsVat,
      hasVatNumber: vatCtx.hasVatNumber,
    },
    opts
  );
  run.absorb(journal);
  const chartVersionId = /** @type {any} */ (opts).chartVersionId || input.chartVersionId || ACTIVE_CHART_DEFAULT;
  const lines = (journal.result || []).map((l) =>
    stampDraftLine(enrichJournalLine({ ...l }), { versionId: chartVersionId })
  );
  const balance = assertBalanced(lines);
  return run.finish({
    status: "DRAFT",
    journal: "purchases",
    date: input.date,
    reference: input.reference,
    label: input.label || "",
    lines,
    balance,
    chart_version_id: chartVersionId,
    ht,
    vat: tva,
    account,
    postingId: null,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
    vatAccountsActive: vatCtx.vatAccountsActive,
    pcmnSource: PCMN_SOURCE.id,
    honesty: "Écriture d'achat DRAFT — non postée.",
    engineRunId: journal.traceId || run.id,
  });
}

/**
 * Construit journaux période depuis factures / dépenses workspace.
 * @param {{
 *   invoices?: any[],
 *   expenses?: any[],
 *   from?: string,
 *   to?: string,
 *   vatRegime?: string|null,
 *   vatExempt?: boolean,
 *   hasVatNumber?: boolean,
 *   profile?: Record<string, any>,
 * }} input
 */
export function buildPeriodJournals(input) {
  const from = input.from;
  const to = input.to;
  const vatCtx = buildVatAccountContext(input);
  const inPeriod = (d) => {
    if (!d) return true;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  };

  /** @type {any[]} */
  const sales = [];
  for (const inv of input.invoices || []) {
    if (!inPeriod(inv.date || inv.issueDate)) continue;
    if (inv.docKind === "quote" || inv.docKind === "recurring_schedule") continue;
    const isNc = inv.docKind === "credit_note" || inv.type === "credit_note";
    const entry = buildSalesJournalEntry({
      date: inv.date || inv.issueDate,
      reference: inv.id,
      ht: Math.abs(Number(inv.htAbsolute ?? inv.ht) || 0),
      tva: inv.vatAmount != null ? Math.abs(Number(inv.vatAmount)) : undefined,
      tauxTva: inv.tva ?? inv.tauxTva ?? 21,
      label: inv.client || inv.objet || "",
      type: isNc ? "credit_note" : "standard",
      vatRegime: vatCtx.vatRegime,
      vatExempt: vatCtx.vatExempt,
      hasVatNumber: vatCtx.hasVatNumber,
    });
    sales.push(entry.result || entry);
  }

  /** @type {any[]} */
  const purchases = [];
  for (const exp of input.expenses || []) {
    if (!inPeriod(exp.date)) continue;
    const entry = buildPurchaseJournalEntry({
      date: exp.date,
      reference: exp.id || exp.invoiceNumber || `EXP-${exp.date}`,
      ht: exp.ht,
      tva: exp.tva,
      ttc: exp.ttc,
      tauxTva: exp.tauxTva ?? 21,
      label: exp.marchand || exp.note || "",
      category: exp.categorie || exp.category,
      hasInvoice: exp.hasInvoice !== false,
      usagePro: exp.usagePro,
      vatRegime: vatCtx.vatRegime,
      vatExempt: vatCtx.vatExempt,
      hasVatNumber: vatCtx.hasVatNumber,
    });
    purchases.push(entry.result || entry);
  }

  return {
    status: "DRAFT",
    ledgerPersisted: false,
    postingId: null,
    enclosedAutoPostActive: false,
    vatAccountsActive: vatCtx.vatAccountsActive,
    pcmnSource: PCMN_SOURCE.id,
    honesty:
      "Journaux PCMN simplifié calculés en mémoire — pas de grand livre durable tant que non postés (RLS + GO).",
    sales,
    purchases,
    counts: { sales: sales.length, purchases: purchases.length },
  };
}
