// @ts-check
/**
 * Grand livre — couche DRAFT + mapping PCMN simplifié.
 * Jamais d'auto-post. Migration Beta non appliquée ici.
 */
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";
import { assertBalanced } from "./assertBalanced.js";
import { buildPeriodJournals } from "./journals.js";
import { computeResult } from "./accountingEngine.js";
import { labelForAccount, PCMN_SOURCE } from "../pcmn/simplifiedCatalog.js";

/**
 * Agrège les lignes de journaux en comptes (grand livre brouillon).
 * @param {{ sales?: any[], purchases?: any[], extraEntries?: any[] }} journals
 */
export function buildDraftLedger(journals) {
  /** @type {Record<string, { account: string, accountLabel: string, debit: number, credit: number, movements: any[] }>} */
  const accounts = {};
  const add = (entry) => {
    for (const line of entry.lines || []) {
      const acc = String(line.account);
      if (!accounts[acc]) {
        accounts[acc] = {
          account: acc,
          accountLabel: line.accountLabel || labelForAccount(acc),
          debit: 0,
          credit: 0,
          movements: [],
        };
      }
      accounts[acc].debit = round2(accounts[acc].debit + (Number(line.debit) || 0));
      accounts[acc].credit = round2(accounts[acc].credit + (Number(line.credit) || 0));
      accounts[acc].movements.push({
        date: entry.date,
        reference: entry.reference,
        journal: entry.journal,
        debit: Number(line.debit) || 0,
        credit: Number(line.credit) || 0,
        label: entry.label || "",
        status: entry.status || "DRAFT",
      });
    }
  };
  for (const e of journals.sales || []) add(e);
  for (const e of journals.purchases || []) add(e);
  for (const e of journals.extraEntries || []) add(e);

  const rows = Object.values(accounts)
    .map((a) => ({
      ...a,
      balance: round2(a.debit - a.credit),
    }))
    .sort((a, b) => a.account.localeCompare(b.account));

  const totalDebit = round2(rows.reduce((s, r) => s + r.debit, 0));
  const totalCredit = round2(rows.reduce((s, r) => s + r.credit, 0));

  return {
    status: "DRAFT",
    ledgerPersisted: false,
    postingId: null,
    enclosedAutoPostActive: false,
    pcmnSource: PCMN_SOURCE.id,
    honesty: "Grand livre DRAFT — non opposable tant que non posté en base RLS.",
    accounts: rows,
    totals: { debit: totalDebit, credit: totalCredit, balanced: Math.abs(totalDebit - totalCredit) < 0.02 },
  };
}

/**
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
export function prepareDraftLedgerFromWorkspace(input, opts = {}) {
  const run = createRun("Ledger.prepareDraft", input, opts);
  const journals = buildPeriodJournals(input);
  const ledger = buildDraftLedger(journals);

  const salesHt = (input.invoices || [])
    .filter((i) => i.docKind !== "quote" && i.docKind !== "credit_note" && i.type !== "credit_note")
    .reduce((s, i) => s + Math.abs(Number(i.ht) || 0), 0);
  const creditHt = (input.invoices || [])
    .filter((i) => i.docKind === "credit_note" || i.type === "credit_note")
    .reduce((s, i) => s + Math.abs(Number(i.htAbsolute ?? i.ht) || 0), 0);
  const purchasesHt = (input.expenses || []).reduce((s, e) => {
    if (e.ht != null) return s + Math.abs(Number(e.ht) || 0);
    const ttc = Number(e.ttc) || 0;
    const tva = Number(e.tva) || 0;
    return s + Math.max(0, ttc - tva);
  }, 0);

  const result = computeResult(
    {
      sales: salesHt,
      creditNotesIssued: creditHt,
      purchases: purchasesHt,
    },
    opts
  );
  run.absorb(result);

  return run.finish({
    status: "DRAFT",
    ledgerPersisted: false,
    postingId: null,
    enclosedAutoPostActive: false,
    pcmnSource: PCMN_SOURCE.id,
    vatAccountsActive: journals.vatAccountsActive,
    journals,
    ledger,
    accountingResult: result.result,
    confidence: result.confidence?.status || "ESTIMATE",
  });
}

/**
 * Prépare un lot durable (structure) — ne pousse pas sans client Supabase + GO.
 * @param {{ entries: any[], userId?: string }} input
 */
export function prepareDurableLedgerBatch(input) {
  const entries = input.entries || [];
  const unbalanced = entries.filter((e) => e.balance && e.balance.ok === false);
  if (unbalanced.length) {
    return {
      ok: false,
      reason: "UNBALANCED_ENTRIES",
      message: "Écritures non équilibrées — refus de préparation durable.",
      status: "DRAFT",
      ledgerPersisted: false,
      enclosedAutoPostActive: false,
    };
  }
  const rows = [];
  for (const e of entries) {
    for (const line of e.lines || []) {
      rows.push({
        user_id: input.userId || null,
        journal: e.journal,
        entry_date: e.date,
        reference: e.reference,
        account: String(line.account),
        account_label: line.accountLabel || labelForAccount(line.account),
        debit: Number(line.debit) || 0,
        credit: Number(line.credit) || 0,
        label: e.label || "",
        status: "DRAFT",
        engine_run_id: e.engineRunId || null,
        payload: { source: "prepareDurableLedgerBatch", pcmnSource: PCMN_SOURCE.id },
      });
    }
  }
  return {
    ok: true,
    status: "DRAFT",
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
    honesty: "Lot prêt pour insert RLS — non écrit tant que non appelé via data layer + auth + GO.",
    rows,
    count: rows.length,
  };
}

/**
 * Validation d'une écriture avant post (toujours confirm humain).
 * @param {any} entry
 */
export function validateLedgerEntry(entry) {
  if (!entry?.lines?.length) {
    return { ok: false, reason: "NO_LINES", status: "DRAFT" };
  }
  const balance = assertBalanced(entry.lines);
  if (!balance.ok) {
    return { ok: false, reason: "UNBALANCED", balance, status: "DRAFT" };
  }
  return {
    ok: true,
    status: entry.status || "DRAFT",
    confirmRequired: true,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
    balance,
  };
}
