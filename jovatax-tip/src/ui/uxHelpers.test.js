import { describe, expect, it } from "vitest";
import { buildUnifiedTasks, explainError, EMPTY_COPY } from "./uxHelpers.js";

describe("P1 UX helpers", () => {
  it("unifie alertes + factures retard + docs manquants", () => {
    const tasks = buildUnifiedTasks({
      alertes: [{ id: "a1", title: "TVA", message: "soon", severity: "urgent", kind: "deadline" }],
      factures: [{ id: "F1", statut: "en retard", client: "Acme" }],
      depenses: [{ id: "D1", tva: 21, hasInvoice: false, marchand: "Shop" }],
    });
    expect(tasks.some((t) => t.source === "alert")).toBe(true);
    expect(tasks.some((t) => t.source === "invoice")).toBe(true);
    expect(tasks.some((t) => t.source === "expense")).toBe(true);
    expect(tasks[0].severity).toBe("urgent");
  });

  it("explainError propose solution", () => {
    const e = explainError("NO_EMAIL_PROVIDER");
    expect(e.solution).toMatch(/BLOCKED/i);
    expect(explainError("UNKNOWN_X", "fallback").title).toBe("fallback");
  });

  it("EMPTY_COPY factures / grants", () => {
    expect(EMPTY_COPY.factures.cta).toBeTruthy();
    expect(EMPTY_COPY.grants.body).toMatch(/explicite/i);
  });
});
