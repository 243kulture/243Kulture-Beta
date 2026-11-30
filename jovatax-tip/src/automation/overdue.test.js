import { describe, expect, it } from "vitest";
import { applyOverdueFromDates, isPastDue, isOpenInvoice, overdueActionSuggestions } from "./overdue.js";

describe("overdue from dates", () => {
  it("isPastDue compare YYYY-MM-DD", () => {
    expect(isPastDue("2026-10-13", "2026-10-01")).toBe(true);
    expect(isPastDue("2026-10-13", "2026-10-13")).toBe(false);
    expect(isPastDue("2026-10-13", null)).toBe(false);
  });

  it("ne marque pas payée / annulée", () => {
    const { factures, changed } = applyOverdueFromDates(
      [
        { id: "A", statut: "payée", echeance: "2020-01-01", client: "X" },
        { id: "B", statut: "en attente", echeance: "2020-01-01", client: "Y" },
      ],
      "2026-10-13"
    );
    expect(changed).toHaveLength(1);
    expect(changed[0].id).toBe("B");
    expect(factures.find((f) => f.id === "B").statut).toBe("en retard");
    expect(factures.find((f) => f.id === "A").statut).toBe("payée");
  });

  it("idempotent si déjà en retard", () => {
    const { changed } = applyOverdueFromDates(
      [{ id: "C", statut: "en retard", echeance: "2020-01-01" }],
      "2026-10-13"
    );
    expect(changed).toHaveLength(0);
  });

  it("suggestions pour retards", () => {
    const s = overdueActionSuggestions([
      { id: "D", statut: "en retard", echeance: "2020-01-01", client: "Z" },
    ]);
    expect(s[0].kind).toBe("invoice_overdue");
    expect(s[0].honesty || s[0].suggestion).toMatch(/relance/i);
  });

  it("isOpenInvoice", () => {
    expect(isOpenInvoice({ statut: "en attente" })).toBe(true);
    expect(isOpenInvoice({ statut: "payée" })).toBe(false);
    expect(isOpenInvoice({ statut: "en attente", archived: true })).toBe(false);
  });
});
