// @ts-check
/**
 * Balance générale (trial balance) — cohérente AccountingEngine + PCMN DRAFT.
 */
import { round2 } from "../core/math.js";
import { buildDraftLedger, prepareDraftLedgerFromWorkspace } from "./ledger.js";
import { labelForAccount, PCMN_SOURCE } from "../pcmn/simplifiedCatalog.js";

/**
 * @param {{ accounts: { account: string, accountLabel?: string, debit: number, credit: number, balance?: number }[], status?: string, ledgerPersisted?: boolean, honesty?: string }} ledger
 */
export function trialBalanceFromLedger(ledger) {
  const rows = (ledger.accounts || []).map((a) => {
    const debit = round2(a.debit || 0);
    const credit = round2(a.credit || 0);
    const net = round2(debit - credit);
    return {
      account: a.account,
      accountLabel: a.accountLabel || labelForAccount(a.account),
      debit: net >= 0 ? net : 0,
      credit: net < 0 ? round2(-net) : 0,
      grossDebit: debit,
      grossCredit: credit,
    };
  });
  const totalDebit = round2(rows.reduce((s, r) => s + r.debit, 0));
  const totalCredit = round2(rows.reduce((s, r) => s + r.credit, 0));
  return {
    status: ledger.status || "DRAFT",
    ledgerPersisted: !!ledger.ledgerPersisted,
    postingId: null,
    enclosedAutoPostActive: false,
    pcmnSource: PCMN_SOURCE.id,
    honesty: ledger.honesty || "Balance DRAFT — pas un export comptable certifié.",
    rows,
    totals: {
      debit: totalDebit,
      credit: totalCredit,
      balanced: Math.abs(totalDebit - totalCredit) < 0.02,
    },
  };
}

/**
 * @param {{ invoices?: any[], expenses?: any[], from?: string, to?: string, vatRegime?: string|null, vatExempt?: boolean, hasVatNumber?: boolean, profile?: Record<string, any> }} input
 */
export function computeTrialBalance(input, opts = {}) {
  const prep = prepareDraftLedgerFromWorkspace(input, opts);
  const ledger = prep.result?.ledger || buildDraftLedger(prep.result?.journals || {});
  const tb = trialBalanceFromLedger(ledger);
  return {
    ...tb,
    accountingResult: prep.result?.accountingResult || null,
    confidence: prep.result?.confidence || "ESTIMATE",
    engineStatus: prep.confidence?.status || prep.result?.confidence || "ESTIMATE",
    journals: prep.result?.journals || null,
    postingId: null,
    ledgerPersisted: false,
    enclosedAutoPostActive: false,
  };
}
