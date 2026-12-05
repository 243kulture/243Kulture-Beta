import { describe, expect, it } from "vitest";
import {
  planEntitySync,
  mergeRemoteEntity,
  dedupeById,
  compareUpdatedAt,
} from "./syncDiff.js";

describe("planEntitySync", () => {
  it("upserts new local items without wipe", () => {
    const plan = planEntitySync({
      localItems: [{ id: "a", amount: 10, updatedAt: "2026-11-30T10:00:00Z" }],
      remoteRows: [],
    });
    expect(plan.upserts).toHaveLength(1);
    expect(plan.softArchives).toHaveLength(0);
    expect(plan.protectedEmpty).toBe(false);
  });

  it("soft-archives remote missing from local", () => {
    const plan = planEntitySync({
      localItems: [{ id: "a", updatedAt: "2026-11-30T12:00:00Z" }],
      remoteRows: [
        { id: "a", payload: { id: "a", updatedAt: "2026-11-30T11:00:00Z" } },
        { id: "b", payload: { id: "b", amount: 5 } },
      ],
    });
    expect(plan.upserts.map((x) => x.id)).toContain("a");
    expect(plan.softArchives.map((x) => x.id)).toEqual(["b"]);
    expect(plan.softArchives[0].payload.archived).toBe(true);
    expect(plan.softArchives[0].payload.deletedTrace).toBeTruthy();
  });

  it("protects empty local against accidental wipe", () => {
    const plan = planEntitySync({
      localItems: [],
      remoteRows: [{ id: "x", payload: { id: "x" } }],
      allowEmptyClear: false,
    });
    expect(plan.protectedEmpty).toBe(true);
    expect(plan.softArchives).toHaveLength(0);
  });

  it("allows intentional empty clear", () => {
    const plan = planEntitySync({
      localItems: [],
      remoteRows: [{ id: "x", payload: { id: "x" } }],
      allowEmptyClear: true,
    });
    expect(plan.softArchives).toHaveLength(1);
    expect(plan.softArchives[0].payload.deletedTrace).toBe("sync_diff_empty_clear");
  });

  it("skips overwrite when remote newer and local not dirty", () => {
    const plan = planEntitySync({
      localItems: [{ id: "a", amount: 1, updatedAt: "2026-11-30T10:00:00Z" }],
      remoteRows: [
        {
          id: "a",
          payload: { id: "a", amount: 99, updatedAt: "2026-11-30T12:00:00Z" },
          updated_at: "2026-11-30T12:00:00Z",
        },
      ],
    });
    expect(plan.skippedConflicts).toContain("a");
    expect(plan.upserts.find((x) => x.id === "a")).toBeUndefined();
  });

  it("hardDeletes only listed ids", () => {
    const plan = planEntitySync({
      localItems: [{ id: "keep" }],
      remoteRows: [
        { id: "keep", payload: { id: "keep" } },
        { id: "gone", payload: { id: "gone" } },
      ],
      hardDeleteIds: ["gone"],
    });
    expect(plan.hardDeletes).toEqual(["gone"]);
    expect(plan.softArchives.find((x) => x.id === "gone")).toBeUndefined();
  });

  it("upsertOnly skips soft-archive of remotes absent from local", () => {
    const plan = planEntitySync({
      localItems: [{ id: "demo-1", dataset: "demo" }],
      remoteRows: [
        { id: "demo-1", payload: { id: "demo-1" } },
        { id: "real-99", payload: { id: "real-99", amount: 500 } },
      ],
      upsertOnly: true,
    });
    expect(plan.upserts.map((x) => x.id)).toContain("demo-1");
    expect(plan.softArchives).toHaveLength(0);
    expect(plan.hardDeletes).toHaveLength(0);
    expect(plan.upsertOnly).toBe(true);
  });
});

describe("mergeRemoteEntity / dedupe", () => {
  it("merges remote without duplicating", () => {
    const next = mergeRemoteEntity([{ id: "a", v: 1 }], { id: "a", payload: { id: "a", v: 2, updatedAt: "2026-12-01T00:00:00Z" } });
    expect(next).toHaveLength(1);
    expect(next[0].v).toBe(2);
  });

  it("respects dirty ids (concurrent invoice)", () => {
    const dirty = new Set(["a"]);
    const next = mergeRemoteEntity(
      [{ id: "a", v: 1 }],
      { id: "a", payload: { id: "a", v: 9, updatedAt: "2026-12-01T00:00:00Z" } },
      dirty
    );
    expect(next[0].v).toBe(1);
  });

  it("removes archived remote from local list", () => {
    const next = mergeRemoteEntity([{ id: "a" }], { id: "a", payload: { id: "a", archived: true } });
    expect(next).toHaveLength(0);
  });

  it("dedupeById keeps newest", () => {
    const out = dedupeById([
      { id: "a", updatedAt: "2026-01-01T00:00:00Z", n: 1 },
      { id: "a", updatedAt: "2026-06-01T00:00:00Z", n: 2 },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].n).toBe(2);
  });

  it("compareUpdatedAt orders correctly", () => {
    expect(compareUpdatedAt({ updatedAt: "2026-02-01" }, { updatedAt: "2026-01-01" })).toBeGreaterThan(0);
  });
});
