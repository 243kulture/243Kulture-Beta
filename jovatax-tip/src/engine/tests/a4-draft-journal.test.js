// @ts-check
import { describe, expect, it } from "vitest";
import { assertBalanced } from "../engines/assertBalanced.js";
import {
  evaluateGates,
  businessPostingKey,
  ENCLOSED_SAFE_CATEGORIES,
} from "../engines/gateEngine.js";
import { prepareDraftJournalEntry } from "../engines/draftJournal.js";
import { journalEntries } from "../engines/accountingEngine.js";
import { createAgentRuntime, H5_DECISION, PRODUCT_LLM_ENABLED } from "../chat/agentRuntime.js";

/** Fixture proche FAC-2026-0847 (proposition E-JE-01). */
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

describe("H5 product flags (déterministe)", () => {
  it("force llmEnabled false même si demandé", () => {
    const rt = createAgentRuntime({ llmEnabled: true });
    expect(rt.llmEnabled).toBe(false);
    expect(PRODUCT_LLM_ENABLED).toBe(false);
    expect(H5_DECISION.decision).toBe("deterministe");
  });
});

describe("assertBalanced", () => {
  it("passe sur écriture achat équilibrée", () => {
    const lines = journalEntries({ kind: "purchase", ht: 100, vat: 21 }).result;
    const bal = assertBalanced(lines);
    expect(bal.ok).toBe(true);
    expect(bal.debit).toBe(121);
    expect(bal.credit).toBe(121);
  });

  it("échoue si déséquilibre forcé", () => {
    const bal = assertBalanced([
      { account: "61", debit: 100, credit: 0 },
      { account: "440", debit: 0, credit: 90 },
    ]);
    expect(bal.ok).toBe(false);
    expect(Math.abs(bal.delta)).toBeGreaterThan(0.01);
  });
});

describe("A4 GateEngine + draft journal", () => {
  it("E-JE-01 fixture FAC-2026-0847 → draft équilibré lié engineRunId", () => {
    const draft = prepareDraftJournalEntry({
      document: FAC_0847,
      documentId: "doc-fac-0847",
      ocrConfidence: 0.97,
      ocrAmbiguous: false,
      existingExpenses: [],
      marginalRate: 0.4,
    });
    expect(draft.result.status).toBe("DRAFT");
    expect(draft.result.ledgerPersisted).toBe(false);
    expect(draft.result.postingId).toBeNull();
    expect(draft.result.enclosedAutoPostActive).toBe(false);
    expect(draft.result.confirmRequired).toBe(true);
    expect(draft.result.ok).toBe(true);
    expect(draft.result.balance.ok).toBe(true);
    expect(draft.result.engineRunId).toBeTruthy();
    expect(draft.result.boundAmounts.every((a) => a.engineRunId === draft.result.engineRunId)).toBe(true);
    const g7 = draft.result.gateResults.find((g) => g.id === "G7");
    expect(g7?.pass).toBe(true);
  });

  it("E-JE-02 TVA incohérente → G4 fail ; pas enclosed", () => {
    const draft = prepareDraftJournalEntry({
      document: {
        ...FAC_0847,
        tva: 40,
        ht: 100,
        ttc: 140,
        tauxTva: 21,
        note: "fournitures papier",
      },
      ocrConfidence: 0.95,
      existingExpenses: [],
    });
    const g4 = draft.result.gateResults.find((g) => g.id === "G4");
    expect(g4?.pass).toBe(false);
    expect(draft.result.enclosedReady).toBe(false);
    expect(draft.result.status).toBe("DRAFT");
    expect(draft.result.enclosedAutoPostActive).toBe(false);
  });

  it("E-JE-03 doublon → G6 fail", () => {
    const draft = prepareDraftJournalEntry({
      document: FAC_0847,
      ocrConfidence: 0.96,
      existingExpenses: [{ ...FAC_0847, id: "exp-1" }],
    });
    const g6 = draft.result.gateResults.find((g) => g.id === "G6");
    expect(g6?.pass).toBe(false);
    expect(draft.result.confirmRequired).toBe(true);
  });

  it("E-JE-04 véhicule / resto hors allowlist enclosed → G9 fail", () => {
    const draft = prepareDraftJournalEntry({
      document: {
        ...FAC_0847,
        marchand: "Garage Auto",
        note: "Réparation véhicule utilitaire",
        category: "vehicule",
      },
      ocrConfidence: 0.98,
      enclosedAutoPost: true,
      enclosedCategoryAllowlist: [...ENCLOSED_SAFE_CATEGORIES],
      existingExpenses: [],
    });
    const g9 = draft.result.gateResults.find((g) => g.id === "G9");
    expect(g9?.pass).toBe(false);
    expect(draft.result.enclosedAutoPostActive).toBe(false);
  });

  it("E-JE-05 confiance OCR basse → G1 fail", () => {
    const draft = prepareDraftJournalEntry({
      document: FAC_0847,
      ocrConfidence: 0.55,
      ocrAmbiguous: false,
      existingExpenses: [],
    });
    const g1 = draft.result.gateResults.find((g) => g.id === "G1");
    expect(g1?.pass).toBe(false);
  });

  it("E-JE-06 lignes déséquilibrées hors moteur → G7 refuse", () => {
    const gates = evaluateGates({
      document: FAC_0847,
      lines: [
        { account: "61", debit: 50, credit: 0 },
        { account: "440", debit: 0, credit: 121 },
      ],
      ocrConfidence: 0.99,
      existingExpenses: [],
    });
    const g7 = gates.result.gateResults.find((g) => g.id === "G7");
    expect(g7?.pass).toBe(false);
    expect(gates.result.enclosedAutoPostActive).toBe(false);
  });

  it("E-JE-07 reverse / POSTED non implémenté (draft only)", () => {
    const draft = prepareDraftJournalEntry({
      document: FAC_0847,
      ocrConfidence: 0.97,
      existingExpenses: [],
    });
    expect(draft.result.status).toBe("DRAFT");
    expect(draft.result.postingId).toBeNull();
    expect(draft.result).not.toHaveProperty("reverseOf");
  });

  it("E-JE-08 clé métier distincte (idempotence G10)", () => {
    const keyA = businessPostingKey(FAC_0847);
    const keyB = businessPostingKey({ ...FAC_0847, invoiceNumber: "FAC-OTHER" });
    expect(keyA).not.toBe(keyB);
    const gates = evaluateGates({
      document: FAC_0847,
      lines: journalEntries({ kind: "purchase", ht: 100, vat: 21 }).result,
      ocrConfidence: 0.97,
      postedKeys: [keyA],
      existingExpenses: [],
    });
    const g10 = gates.result.gateResults.find((g) => g.id === "G10");
    expect(g10?.pass).toBe(false);
  });

  it("G9 enclosedReady possible mais auto-post reste OFF", () => {
    const draft = prepareDraftJournalEntry({
      document: {
        ...FAC_0847,
        note: "Fournitures papier cartouche bureau",
      },
      ocrConfidence: 0.98,
      enclosedAutoPost: true,
      enclosedCategoryAllowlist: [...ENCLOSED_SAFE_CATEGORIES],
      existingExpenses: [],
      marginalRate: 0.4,
    });
    // Même si enclosedReady, A4 n'active pas l'auto-post
    expect(draft.result.enclosedAutoPostActive).toBe(false);
    expect(draft.result.confirmRequired).toBe(true);
    expect(draft.result.status).toBe("DRAFT");
  });
});
