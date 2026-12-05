// @ts-check
/**
 * P0 Dépenses → DRAFT — E-JE-09…15, E-JE-21, E-JE-22 + SEC.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  evaluateGates,
  businessPostingKey,
  ALLOWED_ACCOUNTS_V1,
} from "../engines/gateEngine.js";
import { prepareDraftJournalEntry } from "../engines/draftJournal.js";
import { journalEntries } from "../engines/accountingEngine.js";
import {
  presentGate,
  presentGates,
  canAcceptDraft,
  gateMessageSnapshot,
  DRAFT_ACCEPT_BLOCKING_GATES,
} from "../engines/gateMessages.js";
import {
  runExpenseDraft,
  assertDraftUiBound,
  buildDraftSnapshot,
  markDraftAccepted,
  isDraftException,
} from "../engines/runExpenseDraft.js";
import { buildConfirmedExpense } from "../../ocr/analyzeDocument.js";
import { runSecuredTool, isSecuredToolAllowed } from "../chat/securedTools.js";
import { WRITE_TOOL_NAMES, classifyToolDenial } from "../chat/toolContract.js";
import { PRODUCT_LLM_ENABLED, PRODUCT_AGENT_MODE } from "../chat/productFlags.js";
import { canModifyLedger } from "../../comptable/grants.js";

const here = dirname(fileURLToPath(import.meta.url));

const FAC_0847 = {
  marchand: "Bureau Plus SPRL",
  note: "Fournitures de bureau papier et cartouche",
  date: "2026-03-12",
  invoiceNumber: "FAC-2026-0847",
  vatNumber: "BE0123456789",
  ht: 100,
  tva: 21,
  ttc: 121,
  tauxTva: 21,
  hasInvoice: true,
  usagePro: 1,
};

const balancedLines = () => journalEntries({ kind: "purchase", ht: 100, vat: 21 }).result;

describe("E-P0-UI-01 gate messages FR", () => {
  it("snapshot sévérités + messages stables", () => {
    const snap = gateMessageSnapshot();
    expect(snap.G1.severity).toBe("warning");
    expect(snap.G2.severity).toBe("block");
    expect(snap.G9.severity).toBe("info");
    expect(snap.G9.fr).toMatch(/Validation manuelle/);
    expect(snap.G6.fr).toMatch(/doublon/i);
    expect(DRAFT_ACCEPT_BLOCKING_GATES).toContain("G4");
    expect(DRAFT_ACCEPT_BLOCKING_GATES).not.toContain("G9");
  });

  it("G2 expose la liste des champs manquants", () => {
    const p = presentGate({
      id: "G2",
      pass: false,
      code: "MISSING_FIELDS",
      message: "Champs manquants : fournisseur, date.",
    });
    expect(p.userMessage).toBe("Complète : fournisseur, date.");
    expect(p.severity).toBe("block");
  });
});

describe("E-JE-09 G2 champs manquants", () => {
  const required = [
    ["marchand", "fournisseur"],
    ["date", "date"],
    ["ttc", "TTC"],
    ["invoiceNumber", "n° facture"],
  ];

  for (const [field, label] of required) {
    it(`fail nommé si ${field} manquant`, () => {
      const doc = { ...FAC_0847, [field]: field === "ttc" ? 0 : "" };
      if (field === "ttc") doc.ttc = 0;
      const gates = evaluateGates({
        document: doc,
        lines: balancedLines(),
        ocrConfidence: 0.97,
        existingExpenses: [],
      });
      const g2 = gates.result.gateResults.find((g) => g.id === "G2");
      expect(g2?.pass).toBe(false);
      expect(g2?.code).toBe("MISSING_FIELDS");
      expect(g2?.message?.toLowerCase()).toContain(label.toLowerCase().replace("n° ", ""));
    });
  }

  it("fail si TVA et taux absents", () => {
    const doc = { ...FAC_0847 };
    delete doc.tva;
    delete doc.tauxTva;
    const gates = evaluateGates({
      document: doc,
      lines: balancedLines(),
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    const g2 = gates.result.gateResults.find((g) => g.id === "G2");
    expect(g2?.pass).toBe(false);
    expect(g2?.message).toMatch(/TVA/i);
  });
});

describe("E-JE-10 G5 classification", () => {
  it("catégorie autre → CLASSIFICATION_UNSAFE", () => {
    const gates = evaluateGates({
      document: {
        ...FAC_0847,
        note: "Divers",
        category: "autre",
        categorie: "autre",
      },
      lines: balancedLines(),
      ocrConfidence: 0.97,
      existingExpenses: [],
      fiscal: { category: "autre" },
    });
    const g5 = gates.result.gateResults.find((g) => g.id === "G5");
    expect(g5?.pass).toBe(false);
    expect(g5?.code).toBe("CLASSIFICATION_UNSAFE");
  });
});

describe("E-JE-11 G8 compte hors allowlist", () => {
  it("compte inventé → ACCOUNT_NOT_IN_PLAN", () => {
    expect(ALLOWED_ACCOUNTS_V1).not.toContain("9999");
    const gates = evaluateGates({
      document: FAC_0847,
      lines: [
        { account: "9999", debit: 121, credit: 0 },
        { account: "440", debit: 0, credit: 121 },
      ],
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    const g8 = gates.result.gateResults.find((g) => g.id === "G8");
    expect(g8?.pass).toBe(false);
    expect(g8?.code).toBe("ACCOUNT_NOT_IN_PLAN");
  });
});

describe("E-JE-12 G3 arrondi 0,01 vs 0,02", () => {
  it("écart 0,01 → pass", () => {
    const gates = evaluateGates({
      document: { ...FAC_0847, ht: 100, tva: 21, ttc: 121.01 },
      lines: balancedLines(),
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    expect(gates.result.gateResults.find((g) => g.id === "G3")?.pass).toBe(true);
  });

  it("écart 0,02 → fail AMOUNT_INCOHERENT", () => {
    const gates = evaluateGates({
      document: { ...FAC_0847, ht: 100, tva: 21, ttc: 121.02 },
      lines: balancedLines(),
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    const g3 = gates.result.gateResults.find((g) => g.id === "G3");
    expect(g3?.pass).toBe(false);
    expect(g3?.code).toBe("AMOUNT_INCOHERENT");
  });
});

describe("E-JE-13 G1 ambiguous malgré conf haute", () => {
  it("ambiguous=true → OCR_LOW_CONFIDENCE", () => {
    const gates = evaluateGates({
      document: FAC_0847,
      lines: balancedLines(),
      ocrConfidence: 0.99,
      ocrAmbiguous: true,
      existingExpenses: [],
    });
    const g1 = gates.result.gateResults.find((g) => g.id === "G1");
    expect(g1?.pass).toBe(false);
    expect(g1?.code).toBe("OCR_LOW_CONFIDENCE");
  });
});

describe("E-JE-14 lignes mutées hors engineRunId", () => {
  it("refuse accept UI si lignes altérées", () => {
    const draft = prepareDraftJournalEntry({
      document: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    const mutated = (draft.result.lines || []).map((l, i) =>
      i === 0 ? { ...l, debit: Number(l.debit || 0) + 5 } : l
    );
    const check = assertDraftUiBound(draft.result, {
      engineRunId: draft.result.engineRunId,
      lines: mutated,
    });
    expect(check.ok).toBe(false);
    expect(check.reason).toBe("LINES_MUTATED");
  });

  it("refuse si boundAmounts orphelin", () => {
    const draft = prepareDraftJournalEntry({
      document: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    const check = assertDraftUiBound(draft.result, {
      engineRunId: draft.result.engineRunId,
      lines: draft.result.lines,
      boundAmounts: [{ engineRunId: "other-run", key: "ttc", value: 121 }],
    });
    expect(check.ok).toBe(false);
    expect(check.reason).toBe("BOUND_AMOUNT_ORPHAN");
  });

  it("accepte snapshot fidèle au même engineRunId", () => {
    const draft = prepareDraftJournalEntry({
      document: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    expect(
      assertDraftUiBound(draft.result, {
        engineRunId: draft.result.engineRunId,
        lines: draft.result.lines,
        boundAmounts: draft.result.boundAmounts,
      }).ok
    ).toBe(true);
  });
});

describe("E-JE-15 double prepare + G10 session", () => {
  it("même doc → même businessKey", () => {
    const a = prepareDraftJournalEntry({
      document: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    const b = prepareDraftJournalEntry({
      document: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    expect(a.result.businessKey).toBe(b.result.businessKey);
    expect(a.result.businessKey).toBe(businessPostingKey(FAC_0847));
  });

  it("G10 fail si clé déjà acceptée en session", () => {
    const key = businessPostingKey(FAC_0847);
    const draft = runExpenseDraft({
      confirmed: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [],
      postedKeys: [key],
    });
    const g10 = draft.result.gateResults.find((g) => g.id === "G10");
    expect(g10?.pass).toBe(false);
    expect(draft.accept.ok).toBe(false);
  });
});

describe("E-JE-21 wire OCR confirm → DRAFT honesty", () => {
  it("runExpenseDraft → DRAFT, postingId null, ledgerPersisted false", () => {
    const draft = runExpenseDraft({
      confirmed: FAC_0847,
      documentId: "doc-wire-21",
      ocrConfidence: 0.96,
      ocrAmbiguous: false,
      existingExpenses: [],
      marginalRate: 0.4,
    });
    expect(draft.result.status).toBe("DRAFT");
    expect(draft.result.postingId).toBeNull();
    expect(draft.result.ledgerPersisted).toBe(false);
    expect(draft.result.enclosedAutoPostActive).toBe(false);
    expect(draft.result.confirmRequired).toBe(true);
    expect(draft.snapshot.postingId).toBeNull();
    expect(draft.snapshot.ledgerPersisted).toBe(false);
    expect(draft.presentedGates).toHaveLength(10);
  });

  it("E-P0-INT-01 buildConfirmedExpense + snapshot cohabitent", () => {
    const draft = runExpenseDraft({
      confirmed: FAC_0847,
      documentId: "doc-int-01",
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    const expense = buildConfirmedExpense({
      id: "D-INT-01",
      source: "ocr",
      documentId: "doc-int-01",
      confirmed: FAC_0847,
      ocr: { confidence: 0.97, method: "pdf", ambiguous: false },
    });
    const accepted = markDraftAccepted(draft.snapshot);
    const payload = { ...expense, draftJournal: accepted, draftException: isDraftException(draft.result) };
    expect(payload.accounting.journalEntries).toBeTruthy();
    expect(payload.draftJournal.status).toBe("DRAFT");
    expect(payload.draftJournal.postingId).toBeNull();
    expect(payload.draftJournal.ledgerPersisted).toBe(false);
    expect(payload).not.toHaveProperty("postingId");
  });
});

describe("E-JE-22 tool draft_journal_entry DENIED", () => {
  it("WRITE list + DENIED sous readOnly / DETERMINISTIC_ONLY", () => {
    expect(WRITE_TOOL_NAMES).toContain("draft_journal_entry");
    expect(isSecuredToolAllowed("draft_journal_entry")).toBe(false);
    expect(classifyToolDenial("draft_journal_entry", { readOnly: true })?.status).toBe("DENIED");
    const r = runSecuredTool({ plan: "essentiel", userId: "u1" }, "draft_journal_entry", {}, { readOnly: true });
    expect(r.status).toBe("DENIED");
    expect(PRODUCT_LLM_ENABLED).toBe(false);
    expect(PRODUCT_AGENT_MODE).toBe("DETERMINISTIC_ONLY");
  });
});

describe("P0 security", () => {
  it("E-P0-SEC-01 draft in-process — pas d'egress Edge/LLM dans modules", () => {
    const draftSrc = readFileSync(join(here, "../engines/draftJournal.js"), "utf8");
    const runSrc = readFileSync(join(here, "../engines/runExpenseDraft.js"), "utf8");
    for (const src of [draftSrc, runSrc]) {
      expect(src).not.toMatch(/fetch\s*\(/);
      expect(src).not.toMatch(/openai|anthropic|functions\.invoke/i);
    }
    expect(PRODUCT_LLM_ENABLED).toBe(false);
  });

  it("E-P0-SEC-02 isolation existingExpenses user A ≠ B", () => {
    const expensesA = [{ ...FAC_0847, id: "A1", ownerUserId: "user-a" }];
    const expensesB = [
      {
        ...FAC_0847,
        id: "B1",
        ownerUserId: "user-b",
        invoiceNumber: "FAC-B-ONLY",
        marchand: "Autre Fournisseur",
      },
    ];
    const draftA = runExpenseDraft({
      confirmed: { ...FAC_0847, invoiceNumber: "FAC-B-ONLY", marchand: "Autre Fournisseur" },
      existingExpenses: expensesA, // workspace A only — no B data
      ocrConfidence: 0.97,
    });
    // Sans expenses B, pas de doublon G6 même si B a la même facture ailleurs
    const g6 = draftA.result.gateResults.find((g) => g.id === "G6");
    expect(g6?.pass).toBe(true);
    // Si on fuitait B dans existingExpenses, G6 failerait :
    const leaked = runExpenseDraft({
      confirmed: { ...FAC_0847, invoiceNumber: "FAC-B-ONLY", marchand: "Autre Fournisseur", ttc: 121 },
      existingExpenses: [...expensesA, ...expensesB],
      ocrConfidence: 0.97,
    });
    expect(leaked.result.gateResults.find((g) => g.id === "G6")?.pass).toBe(false);
  });

  it("E-P0-SEC-03 snapshot sans secrets", () => {
    const draft = runExpenseDraft({
      confirmed: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    const json = JSON.stringify(draft.snapshot);
    expect(json).not.toMatch(/VITE_/);
    expect(json).not.toMatch(/service_role|anon_key|Bearer\s/i);
    expect(json).not.toMatch(/sk-[a-zA-Z0-9]{10,}/);
  });

  it("E-P0-SEC-04 accountant grant : aucune écriture ledger", () => {
    expect(canModifyLedger({ status: "active", permissions: { modify: true } })).toBe(false);
  });
});

describe("P0 accept helpers", () => {
  it("canAcceptDraft bloque G4/G6 et G9 n'est pas bloquant seul", () => {
    const okDraft = runExpenseDraft({
      confirmed: {
        ...FAC_0847,
        note: "Fournitures papier cartouche bureau",
      },
      ocrConfidence: 0.98,
      existingExpenses: [],
      marginalRate: 0.4,
    });
    // G9 fail toujours (enclosed OFF) mais n'est pas dans blocking list
    const g9 = okDraft.result.gateResults.find((g) => g.id === "G9");
    expect(g9?.pass).toBe(false);
    const blockingFails = (okDraft.result.gateResults || []).filter(
      (g) => !g.pass && DRAFT_ACCEPT_BLOCKING_GATES.includes(g.id)
    );
    if (blockingFails.length === 0) {
      expect(canAcceptDraft(okDraft.result).ok).toBe(true);
    }
    const dup = runExpenseDraft({
      confirmed: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [{ ...FAC_0847, id: "dup" }],
    });
    expect(canAcceptDraft(dup.result).ok).toBe(false);
    expect(presentGates(dup.result.gateResults).find((g) => g.id === "G6")?.severity).toBe("block");
  });

  it("markDraftAccepted garde honesty non-ledger", () => {
    const snap = buildDraftSnapshot({
      status: "DRAFT",
      engineRunId: "r1",
      lines: [],
      gateResults: [],
      postingId: null,
      ledgerPersisted: false,
    });
    const accepted = markDraftAccepted(snap);
    expect(accepted.status).toBe("DRAFT");
    expect(accepted.postingId).toBeNull();
    expect(accepted.ledgerPersisted).toBe(false);
    expect(accepted.enclosedAutoPostActive).toBe(false);
    expect(accepted.acceptedAt).toBeTruthy();
  });
});
