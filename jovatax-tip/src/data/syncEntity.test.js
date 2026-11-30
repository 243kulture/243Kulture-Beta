import { describe, expect, it, vi, beforeEach } from "vitest";

const upsert = vi.fn(async () => ({ error: null }));
const deleteEq2 = vi.fn(async () => ({ error: null }));
const deleteEq1 = vi.fn(() => ({ eq: deleteEq2 }));
const del = vi.fn(() => ({ eq: deleteEq1 }));

let remoteData = [];

vi.mock("../lib/supabase.js", () => ({
  getSupabase: () => ({
    from: () => ({
      select: () => ({
        eq: async () => ({ data: remoteData, error: null }),
      }),
      upsert,
      delete: del,
    }),
  }),
}));

describe("syncEntityCollection", () => {
  beforeEach(() => {
    upsert.mockClear();
    del.mockClear();
    remoteData = [];
    // navigator.onLine
    Object.defineProperty(globalThis, "navigator", {
      value: { onLine: true },
      configurable: true,
    });
  });

  it("upserts without prior delete-all", async () => {
    const { syncInvoices } = await import("./syncEntity.js");
    remoteData = [];
    const phases = [];
    const result = await syncInvoices("user-1", [{ id: "inv-1", total: 42 }], {
      onPhase: (p) => phases.push(p),
    });
    expect(result.confirmed).toBe(true);
    expect(upsert).toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect(phases).toContain("saving");
    expect(phases).toContain("saved");
  });

  it("protects empty list (expense no-loss)", async () => {
    const { syncExpenses } = await import("./syncEntity.js");
    remoteData = [{ id: "e1", payload: { id: "e1", amount: 9 }, updated_at: "2026-11-01T00:00:00Z" }];
    const result = await syncExpenses("user-1", [], { allowEmptyClear: false });
    expect(result.protectedEmpty).toBe(true);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("soft-archives on intentional clear", async () => {
    const { syncDocuments } = await import("./syncEntity.js");
    remoteData = [{ id: "d1", payload: { id: "d1" }, updated_at: "2026-11-01T00:00:00Z" }];
    const result = await syncDocuments("user-1", [], { allowEmptyClear: true });
    expect(result.confirmed).toBe(true);
    expect(upsert).toHaveBeenCalled();
    const rows = upsert.mock.calls[0][0];
    expect(rows[0].payload.archived).toBe(true);
  });
});
