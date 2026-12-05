import { describe, expect, it } from "vitest";
import { markCollectionDirty, clearConfirmedDirtyIds, createDirtyTracker } from "./dirtyIds.js";
import { mergeRemoteEntity } from "./syncDiff.js";

describe("dirtyIds scoped clear — multi-collection", () => {
  it("1. invoices dirty + expenses dirty simultaneously", () => {
    const t = createDirtyTracker();
    t.mark([{ id: "inv-1" }, { id: "inv-2" }]);
    t.mark([{ id: "exp-1" }]);
    expect(t.has("inv-1")).toBe(true);
    expect(t.has("inv-2")).toBe(true);
    expect(t.has("exp-1")).toBe(true);
  });

  it("2. confirm invoices without clearing expense dirty", () => {
    const t = createDirtyTracker();
    const invSnap = t.mark([{ id: "inv-1" }]);
    t.mark([{ id: "exp-9" }]);
    t.confirm(invSnap, { confirmed: true });
    expect(t.has("inv-1")).toBe(false);
    expect(t.has("exp-9")).toBe(true);
  });

  it("3. confirm expenses without clearing document dirty", () => {
    const t = createDirtyTracker();
    t.mark([{ id: "doc-keep" }]);
    const expSnap = t.mark([{ id: "exp-1" }, { id: "exp-2" }]);
    t.confirm(expSnap, { confirmed: true });
    expect(t.has("exp-1")).toBe(false);
    expect(t.has("exp-2")).toBe(false);
    expect(t.has("doc-keep")).toBe(true);
  });

  it("4. local edit during in-flight sync keeps re-dirtied id", () => {
    const t = createDirtyTracker();
    const snap = t.mark([{ id: "inv-1" }, { id: "inv-2" }]);
    // User edits inv-1 while sync is in flight → generation bumps
    t.mark([{ id: "inv-1" }]);
    t.confirm(snap, { confirmed: true });
    expect(t.has("inv-1")).toBe(true);
    expect(t.has("inv-2")).toBe(false);
  });

  it("5. network failure then retry — unconfirmed keeps dirty; retry clears", () => {
    const t = createDirtyTracker();
    const failSnap = t.mark([{ id: "inv-1" }]);
    t.confirm(failSnap, { confirmed: false });
    expect(t.has("inv-1")).toBe(true);

    const retrySnap = t.mark([{ id: "inv-1" }]);
    t.confirm(retrySnap, { confirmed: true });
    expect(t.has("inv-1")).toBe(false);
  });

  it("6. concurrent sync of multiple collections", () => {
    const t = createDirtyTracker();
    const invSnap = t.mark([{ id: "inv-a" }]);
    const expSnap = t.mark([{ id: "exp-b" }]);
    const docSnap = t.mark([{ id: "doc-c" }]);

    // invoices confirm first — must not wipe expense/doc dirty
    t.confirm(invSnap, { confirmed: true });
    expect(t.has("inv-a")).toBe(false);
    expect(t.has("exp-b")).toBe(true);
    expect(t.has("doc-c")).toBe(true);

    t.confirm(expSnap, { confirmed: true });
    expect(t.has("exp-b")).toBe(false);
    expect(t.has("doc-c")).toBe(true);

    t.confirm(docSnap, { confirmed: true });
    expect(t.has("doc-c")).toBe(false);
  });

  it("dirty local wins until scoped confirm (mergeRemoteEntity)", () => {
    const dirty = new Set();
    const gens = new Map();
    const snap = markCollectionDirty(dirty, gens, [{ id: "inv-1" }]);
    const local = [{ id: "inv-1", amount: 10 }];
    const remote = mergeRemoteEntity(
      local,
      { id: "inv-1", payload: { id: "inv-1", amount: 999, updatedAt: "2099-01-01T00:00:00Z" } },
      dirty
    );
    expect(remote[0].amount).toBe(10);

    clearConfirmedDirtyIds(dirty, gens, snap);
    const after = mergeRemoteEntity(
      local,
      { id: "inv-1", payload: { id: "inv-1", amount: 999, updatedAt: "2099-01-01T00:00:00Z" } },
      dirty
    );
    expect(after[0].amount).toBe(999);
  });
});
