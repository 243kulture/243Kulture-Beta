import { describe, expect, it, vi } from "vitest";
import { demoLoadSyncOpts, demoClearSyncOpts, confirmDemoClear } from "./demoSyncPolicy.js";
import { planEntitySync } from "./syncDiff.js";

describe("demoSyncPolicy — empty clear / collateral archive", () => {
  it("chargerExemples uses upsert-only (allowEmptyClear false)", () => {
    const opts = demoLoadSyncOpts({ onPhase: () => {} });
    expect(opts.allowEmptyClear).toBe(false);
    expect(opts.upsertOnly).toBe(true);
  });

  it("demo load does not soft-archive remote real rows missing from demo set", () => {
    const demoLocal = [{ id: "demo-1", dataset: "demo", amount: 1 }];
    const remote = [
      { id: "demo-1", payload: { id: "demo-1", dataset: "demo" } },
      { id: "real-99", payload: { id: "real-99", amount: 500, client: "Vrai client" } },
    ];
    const loadOpts = demoLoadSyncOpts();
    const plan = planEntitySync({
      localItems: demoLocal,
      remoteRows: remote,
      allowEmptyClear: loadOpts.allowEmptyClear,
      upsertOnly: loadOpts.upsertOnly,
    });
    expect(plan.upserts.some((u) => u.id === "demo-1")).toBe(true);
    expect(plan.softArchives).toHaveLength(0);
    expect(plan.hardDeletes).toHaveLength(0);

    const emptyDemoRace = planEntitySync({
      localItems: [],
      remoteRows: remote,
      allowEmptyClear: false,
      upsertOnly: false,
    });
    expect(emptyDemoRace.protectedEmpty).toBe(true);
    expect(emptyDemoRace.softArchives).toHaveLength(0);
  });

  it("viderExemples keep allowEmptyClear but require confirm", () => {
    expect(demoClearSyncOpts().allowEmptyClear).toBe(true);
    const deny = vi.fn(() => false);
    expect(confirmDemoClear(deny)).toBe(false);
    expect(deny).toHaveBeenCalledOnce();

    const allow = vi.fn(() => true);
    expect(confirmDemoClear(allow)).toBe(true);
  });

  it("confirmed empty clear soft-archives remote with empty_clear trace", () => {
    const plan = planEntitySync({
      localItems: [],
      remoteRows: [{ id: "x1", payload: { id: "x1" } }],
      allowEmptyClear: demoClearSyncOpts().allowEmptyClear,
    });
    expect(plan.protectedEmpty).toBe(false);
    expect(plan.softArchives[0].payload.deletedTrace).toMatch(/empty_clear/);
  });
});
