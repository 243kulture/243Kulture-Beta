// @ts-check
/**
 * L0 A2 — call-sites LLM / DRAFT (GO B unit). Pas seulement les constantes.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createAgentRuntime,
  runAgentTurn,
  PRODUCT_LLM_ENABLED,
  PRODUCT_AGENT_MODE,
  H5_DECISION,
} from "../chat/agentRuntime.js";
import { resolveLlmEnabled } from "../chat/productFlags.js";
import { createChatState } from "../chat/chatbot.js";
import { prepareDraftJournalEntry } from "../engines/draftJournal.js";
import { runExpenseDraft } from "../engines/runExpenseDraft.js";
import { processInvoiceToDraft } from "../engines/invoiceBatchDraft.js";
import { prepareSaleDraftOnInvoiceValidate } from "../../billing/quoteSaleDraft.js";
import { buildSalesJournalEntry, buildPurchaseJournalEntry } from "../engines/journals.js";
import { prepareDraftLedgerFromWorkspace } from "../engines/ledger.js";
import { computeTrialBalance } from "../engines/trialBalance.js";
import { journalEntries } from "../engines/accountingEngine.js";
import { cabinetDraftLedgerView } from "../../comptable/pcmnDraft.js";
import { evaluateGates } from "../engines/gateEngine.js";
import { canAcceptDraft } from "../engines/gateMessages.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const FAC = {
  marchand: "Bureau Plus SPRL",
  note: "Fournitures de bureau",
  date: "2026-03-12",
  invoiceNumber: "FAC-L0-001",
  vatNumber: "BE0123456789",
  ht: 100,
  tva: 21,
  ttc: 121,
  tauxTva: 21,
  hasInvoice: true,
  usagePro: 1,
};

function assertDraftSafe(result, label) {
  expect(result, label).toBeTruthy();
  if (result.status != null) expect(result.status, label).toBe("DRAFT");
  if ("enclosedAutoPostActive" in result) {
    expect(result.enclosedAutoPostActive, label).toBe(false);
  }
  if ("postingId" in result) expect(result.postingId, label).toBeNull();
  if ("ledgerPersisted" in result) expect(result.ledgerPersisted, label).not.toBe(true);
  if ("autoPosted" in result) expect(result.autoPosted, label).not.toBe(true);
}

describe("L0 A2 — LLM flags call-sites", () => {
  it("constantes + resolveLlmEnabled(true) restent false", () => {
    expect(PRODUCT_LLM_ENABLED).toBe(false);
    expect(PRODUCT_AGENT_MODE).toBe("DETERMINISTIC_ONLY");
    expect(resolveLlmEnabled(true)).toBe(false);
    expect(H5_DECISION.decision).toBe("deterministe");
  });

  it("createAgentRuntime({ llmEnabled: true }) force false", () => {
    const rt = createAgentRuntime({ llmEnabled: true });
    expect(rt.llmEnabled).toBe(false);
  });

  it("runAgentTurn ne prend pas la branche LLM (runtime forcé false)", () => {
    const rt = createAgentRuntime({ llmEnabled: true });
    const agent = runAgentTurn("Combien d'impôts ?", createChatState({ plan: "essentiel" }), rt);
    expect(rt.llmEnabled).toBe(false);
    // Branche LLM désactivée ⇒ pas d'erreur LLM_DISABLED forcée via rt.llmEnabled
    expect(agent).toBeTruthy();
  });
});

describe("L0 A2 — draft / anti-POSTED call-sites", () => {
  it("prepareDraftJournalEntry → DRAFT safe", () => {
    const draft = prepareDraftJournalEntry({
      document: FAC,
      documentId: "doc-l0",
      ocrConfidence: 0.95,
      existingExpenses: [],
    });
    assertDraftSafe(draft.result, "draftJournal");
    expect(canAcceptDraft(draft.result).ok || draft.result.confirmRequired).toBeTruthy();
  });

  it("runExpenseDraft → DRAFT safe", () => {
    const out = runExpenseDraft({
      confirmed: FAC,
      documentId: "exp-l0",
      ocrConfidence: 0.9,
    });
    assertDraftSafe(out.result, "runExpenseDraft");
    expect(out.accept).toBeTruthy();
  });

  it("processInvoiceToDraft (plan pro) → DRAFT safe", () => {
    const out = processInvoiceToDraft({
      plan: "pro_69",
      document: FAC,
      fileName: "fac.pdf",
    });
    assertDraftSafe(out.result, "processInvoiceToDraft");
  });

  it("prepareSaleDraftOnInvoiceValidate → DRAFT safe", () => {
    const out = prepareSaleDraftOnInvoiceValidate({
      plan: "pro_69",
      validate: true,
      invoice: {
        id: "INV-L0-SALE",
        ht: 100,
        tva: 21,
        date: "2026-03-12",
        objet: "Presta",
      },
      bookedKeys: new Set(),
    });
    assertDraftSafe(out.result, "saleDraft");
  });

  it("journals / ledger / trialBalance / accountingEngine / pcmn / gates", () => {
    const sales = buildSalesJournalEntry({
      date: "2026-03-12",
      reference: "S1",
      ht: 100,
      tva: 21,
      tauxTva: 21,
      label: "Vente",
    });
    assertDraftSafe(sales.result, "buildSalesJournalEntry");

    const purchase = buildPurchaseJournalEntry({
      date: "2026-03-12",
      reference: "P1",
      ht: 100,
      tva: 21,
      tauxTva: 21,
      label: "Achat",
    });
    assertDraftSafe(purchase.result, "buildPurchaseJournalEntry");

    const ledger = prepareDraftLedgerFromWorkspace({
      sales: [],
      purchases: [{ ...FAC, id: "p1" }],
    });
    assertDraftSafe(ledger.result, "prepareDraftLedgerFromWorkspace");

    const tb = computeTrialBalance({ ledger: ledger.result?.ledger || { accounts: [] } });
    assertDraftSafe(tb.result || tb, "computeTrialBalance");

    const je = journalEntries({ kind: "purchase", ht: 100, vat: 21 });
    // journalEntries wraps lines; enriched status DRAFT
    expect(je.result).toBeTruthy();
    if (je.result?.status) expect(je.result.status).toBe("DRAFT");
    if (je.result && "enclosedAutoPostActive" in je.result) {
      expect(je.result.enclosedAutoPostActive).toBe(false);
    }

    const cab = cabinetDraftLedgerView({ purchases: [{ ...FAC, id: "p1" }] });
    assertDraftSafe(cab, "cabinetDraftLedgerView");

    const gates = evaluateGates({
      document: FAC,
      lines: purchase.result?.lines || [],
      ocrConfidence: 0.95,
    });
    assertDraftSafe(gates.result || gates, "evaluateGates");
  });
});

describe("L0 A2 — scan source anti auto-POSTED", () => {
  function walkJs(dir, out = []) {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === "dist" || name === "android") continue;
      const p = path.join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) walkJs(p, out);
      else if (/\.(js|jsx|mjs)$/.test(name) && !/\.test\./.test(name)) out.push(p);
    }
    return out;
  }

  it("aucun producteur n'assigne enclosedAutoPostActive: true", () => {
    const dirs = [
      path.join(root, "src/engine"),
      path.join(root, "src/billing"),
      path.join(root, "src/comptable"),
    ];
    const hits = [];
    for (const d of dirs) {
      for (const f of walkJs(d)) {
        const text = readFileSync(f, "utf8");
        if (/enclosedAutoPostActive\s*:\s*true/.test(text)) hits.push(path.relative(root, f));
      }
    }
    expect(hits).toEqual([]);
  });

  it("aucun producteur n'assigne status: \"POSTED\"", () => {
    const dirs = [
      path.join(root, "src/engine"),
      path.join(root, "src/billing"),
      path.join(root, "src/comptable"),
    ];
    const hits = [];
    for (const d of dirs) {
      for (const f of walkJs(d)) {
        const text = readFileSync(f, "utf8");
        if (/status\s*:\s*["']POSTED["']/.test(text)) hits.push(path.relative(root, f));
      }
    }
    expect(hits).toEqual([]);
  });
});
