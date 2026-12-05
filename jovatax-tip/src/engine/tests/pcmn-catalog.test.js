import { describe, it, expect } from "vitest";
import {
  listCatalogAccounts,
  mapCategoryToAccount,
  resolvePlanMapping,
  vatAccountsActive,
  searchAccounts,
  mappingsForAccount,
  PCMN_SOURCE,
} from "../pcmn/simplifiedCatalog.js";
import { journalEntries, classifyPurchase } from "../engines/accountingEngine.js";
import { buildSalesJournalEntry, buildPurchaseJournalEntry, buildPeriodJournals } from "../engines/journals.js";
import { prepareDraftLedgerFromWorkspace, validateLedgerEntry } from "../engines/ledger.js";
import { computeTrialBalance } from "../engines/trialBalance.js";
import { cabinetPcmnCatalog, cabinetDraftLedgerView, cabinetSearchPcmnAccounts } from "../../comptable/pcmnDraft.js";
import { ledgerStatusLabel } from "../../legal/legalDevChrome.js";

describe("PCMN simplified catalog", () => {
  it("expose une source moteur interne (pas client / pas imprimable)", () => {
    expect(PCMN_SOURCE.id).toBe("PCMN_BE_SIMPLIFIE_V1");
    expect(PCMN_SOURCE.clientFacing).toBe(false);
    expect(PCMN_SOURCE.printable).toBe(false);
    expect(PCMN_SOURCE.exposure).toBe("engine_only");
    const accounts = listCatalogAccounts({ vatActive: true });
    expect(accounts.some((a) => a.code === "700")).toBe(true);
    expect(accounts.some((a) => a.code === "411")).toBe(true);
    expect(accounts.every((a) => a.simplified)).toBe(true);
  });

  it("searchAccounts par numéro et par libellé + mappings", () => {
    const byNum = searchAccounts({ query: "610" });
    expect(byNum.clientFacing).toBe(false);
    expect(byNum.printable).toBe(false);
    expect(byNum.results[0]?.code).toBe("610");
    expect(byNum.results[0]?.matchOn).toBe("number");
    expect(byNum.results[0]?.mappings.some((m) => m.category === "loyer")).toBe(true);

    const byTitle = searchAccounts({ query: "loyers" });
    expect(byTitle.match).toBe("hit");
    expect(byTitle.results.some((r) => r.code === "610" && r.matchOn === "title")).toBe(true);

    expect(mappingsForAccount("240").some((m) => m.role === "asset")).toBe(true);
  });

  it("masque 411/451 si TVA inactive", () => {
    const accounts = listCatalogAccounts({ vatActive: false });
    expect(accounts.some((a) => a.code === "411")).toBe(false);
    expect(accounts.some((a) => a.code === "451")).toBe(false);
    expect(accounts.some((a) => a.code === "440")).toBe(true);
  });

  it("mappe les catégories dépense → comptes PCMN", () => {
    expect(mapCategoryToAccount("loyer")).toBe("610");
    expect(mapCategoryToAccount("informatique", { treatment: "investissement" })).toBe("240");
    expect(mapCategoryToAccount("marchandises")).toBe("604");
    expect(mapCategoryToAccount("prive")).toBeNull();
  });

  it("désactive les comptes TVA pour exonéré / franchise", () => {
    expect(vatAccountsActive({ vatRegime: "exonere" })).toBe(false);
    expect(vatAccountsActive({ vatRegime: "franchise" })).toBe(false);
    expect(vatAccountsActive({ vatExempt: true })).toBe(false);
    expect(vatAccountsActive({ hasVatNumber: false, activityExempt: true })).toBe(false);
    expect(vatAccountsActive({ hasVatNumber: false })).toBe(true);
    expect(vatAccountsActive({ vatRegime: "normal", hasVatNumber: true })).toBe(true);
    expect(resolvePlanMapping({ vatRegime: "exonere" }).vatDeductible).toBeNull();
  });
});

describe("AccountingEngine ↔ PCMN", () => {
  it("achat assujetti : 61/612 + 411 + 440", () => {
    const lines = journalEntries({ kind: "purchase", ht: 100, vat: 21, account: "612", vatRegime: "normal", hasVatNumber: true }).result;
    expect(lines.map((l) => l.account)).toEqual(["612", "411", "440"]);
    expect(lines.reduce((s, l) => s + l.debit - l.credit, 0)).toBe(0);
    expect(lines.status).toBe("DRAFT");
    expect(lines.enclosedAutoPostActive).toBe(false);
  });

  it("achat exonéré : pas de 411, équilibre HT", () => {
    const lines = journalEntries({ kind: "purchase", ht: 100, vat: 21, account: "61", vatRegime: "exonere" }).result;
    expect(lines.map((l) => l.account)).toEqual(["61", "440"]);
    expect(lines[0].debit).toBe(100);
    expect(lines[1].credit).toBe(100);
    expect(lines.vatAccountsActive).toBe(false);
  });

  it("vente franchise : 400/700 sans 451", () => {
    const lines = journalEntries({ kind: "sale", ht: 100, vat: 21, vatRegime: "franchise" }).result;
    expect(lines.map((l) => l.account)).toEqual(["400", "700"]);
  });

  it("vente normale conserve 400/700/451", () => {
    expect(journalEntries({ kind: "sale", ht: 100, vat: 21, vatRegime: "normal", hasVatNumber: true }).result.map((l) => l.account)).toEqual([
      "400",
      "700",
      "451",
    ]);
  });

  it("classifyPurchase investissement → compte 240 + DRAFT", () => {
    const r = classifyPurchase({
      description: "ordinateur",
      amount: 1500,
      marginalRate: 0.45,
      usagePro: 1,
      hasInvoice: true,
      vatRegime: "normal",
      hasVatNumber: true,
    });
    expect(r.result.account).toBe("240");
    expect(r.result.status).toBe("DRAFT");
    expect(r.result.ledgerPersisted).toBe(false);
    expect(r.result.entries.some((l) => l.account === "411")).toBe(true);
  });

  it("classifyPurchase métier exonéré : TVA non imputée", () => {
    const r = classifyPurchase({
      description: "ordinateur",
      amount: 1500,
      marginalRate: 0.45,
      usagePro: 1,
      hasInvoice: true,
      vatRegime: "exonere",
    });
    expect(r.result.deductibleVat).toBe(0);
    expect(r.result.vatAccountsActive).toBe(false);
    expect(r.result.entries.some((l) => l.account === "411")).toBe(false);
  });
});

describe("Journals / ledger / trial balance DRAFT", () => {
  it("buildSalesJournalEntry marque DRAFT et n'auto-poste pas", () => {
    const r = buildSalesJournalEntry({
      date: "2026-11-01",
      reference: "F-1",
      ht: 200,
      tva: 42,
      vatRegime: "normal",
      hasVatNumber: true,
    });
    expect(r.result.status).toBe("DRAFT");
    expect(r.result.postingId).toBeNull();
    expect(r.result.enclosedAutoPostActive).toBe(false);
    expect(r.result.balance.ok).toBe(true);
  });

  it("buildPurchaseJournalEntry mappe loyer → 610", () => {
    const r = buildPurchaseJournalEntry({
      date: "2026-11-01",
      reference: "D-1",
      ht: 500,
      tva: 105,
      category: "loyer",
      vatRegime: "normal",
      hasVatNumber: true,
    });
    expect(r.result.account).toBe("610");
    expect(r.result.lines[0].account).toBe("610");
  });

  it("prepareDraftLedgerFromWorkspace agrège comptes PCMN", () => {
    const prep = prepareDraftLedgerFromWorkspace({
      invoices: [{ id: "F1", date: "2026-11-01", ht: 100, vatAmount: 21 }],
      expenses: [{ id: "D1", date: "2026-11-02", ht: 50, tva: 10.5, category: "fournitures" }],
      vatRegime: "normal",
      hasVatNumber: true,
    });
    expect(prep.result.status).toBe("DRAFT");
    expect(prep.result.ledger.totals.balanced).toBe(true);
    expect(prep.result.ledger.accounts.some((a) => a.account === "700")).toBe(true);
    expect(prep.result.ledgerPersisted).toBe(false);
  });

  it("validateLedgerEntry exige confirmation humaine", () => {
    const entry = buildPeriodJournals({
      invoices: [{ id: "F1", date: "2026-11-01", ht: 10, vatAmount: 2.1 }],
      vatRegime: "normal",
      hasVatNumber: true,
    }).sales[0];
    const v = validateLedgerEntry(entry);
    expect(v.ok).toBe(true);
    expect(v.confirmRequired).toBe(true);
    expect(v.enclosedAutoPostActive).toBe(false);
  });

  it("computeTrialBalance reste DRAFT", () => {
    const tb = computeTrialBalance({
      invoices: [{ id: "F1", date: "2026-11-01", ht: 100, vatAmount: 21 }],
      vatRegime: "normal",
      hasVatNumber: true,
    });
    expect(tb.status).toBe("DRAFT");
    expect(tb.totals.balanced).toBe(true);
    expect(tb.enclosedAutoPostActive).toBe(false);
  });
});

describe("Cabinet PCMN API interne + hide-grey", () => {
  it("cabinetPcmnCatalog inactive TVA pour avocat exonéré (API, pas UI)", () => {
    const cat = cabinetPcmnCatalog({ vatRegime: "exonere" });
    expect(cat.clientFacing).toBe(false);
    expect(cat.printable).toBe(false);
    expect(cat.vatAccountsActive).toBe(false);
    expect(cat.accounts.every((a) => a.code !== "411" && a.code !== "451")).toBe(true);
    expect(cat.enclosedAutoPostActive).toBe(false);
  });

  it("cabinetSearchPcmnAccounts recherche interne", () => {
    const r = cabinetSearchPcmnAccounts({ query: "clients", vatRegime: "normal" });
    expect(r.clientFacing).toBe(false);
    expect(r.results.some((a) => a.code === "400")).toBe(true);
  });

  it("ledgerStatusLabel masque DRAFT pour testeurs", () => {
    expect(ledgerStatusLabel("DRAFT")).toBe("Brouillon");
  });

  it("cabinetDraftLedgerView renvoie mapping brouillon non client", () => {
    const view = cabinetDraftLedgerView({
      invoices: [{ id: "F1", date: "2026-11-01", ht: 80, vatAmount: 0 }],
      vatExempt: true,
    });
    expect(view.statusLabel).toBe("Brouillon");
    expect(view.clientFacing).toBe(false);
    expect(view.printable).toBe(false);
    expect(view.vatAccountsActive).toBe(false);
    expect(view.ledgerPersisted).toBe(false);
  });
});
