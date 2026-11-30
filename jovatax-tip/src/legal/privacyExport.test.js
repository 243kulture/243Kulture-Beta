import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../data/workspace.js", () => ({
  loadWorkspace: vi.fn(async () => ({
    displayName: "Test",
    plan: "essentiel",
    planSource: "default",
    cashStart: 0,
    demoSamples: false,
    onboarding: {},
    comptable: null,
    fiscalProfile: null,
    invoices: [],
    expenses: [],
    documents: [],
  })),
}));

vi.mock("../data/assistantStore.js", () => ({
  loadAssistantMemory: vi.fn(async () => ({
    userId: "uid-1",
    preferences: {},
    confirmedFacts: {},
    decisions: [],
    disclaimer: "Mémoire assistant ≠ données comptables officielles ni déclaration.",
  })),
  loadOrCreateThread: vi.fn(async () => ({ threadId: "t1", messages: [], persisted: true })),
}));

vi.mock("./consents.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    fetchUserConsents: vi.fn(async () => ({
      legal: [{ doc_type: "privacy", version: "stub-0.1", accepted_at: "2026-01-01" }],
      beta: [],
    })),
  };
});

import { buildPrivacyExport } from "./privacyExport.js";
import { PRIVACY_DOC_VERSION } from "./consents.js";

describe("buildPrivacyExport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("produit un export JSON structuré avec disclaimer + assistant", async () => {
    const payload = await buildPrivacyExport("uid-1", { email: "a@b.c" });
    expect(payload.schema).toBe("jovatax-privacy-export-2");
    expect(payload.privacyDocVersion).toBe(PRIVACY_DOC_VERSION);
    expect(payload.subject.userId).toBe("uid-1");
    expect(payload.subject.email).toBe("a@b.c");
    expect(payload.consents.legal).toHaveLength(1);
    expect(payload.workspace.invoices).toEqual([]);
    expect(payload.disclaimer).toMatch(/VALIDER JURIDIQUEMENT/);
    expect(payload.assistant?.disclaimer).toMatch(/Mémoire assistant/);
    expect(payload.assistant?.memory?.confirmedFacts).toEqual({});
  });
});
