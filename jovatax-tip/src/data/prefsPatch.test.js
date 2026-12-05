import { describe, expect, it, vi } from "vitest";
import {
  buildBiensClientsPrefsPatch,
  buildPendingAppointmentPrefsPatch,
  buildBillingPrefsPatch,
  persistBillingPreferences,
  mergePreferencesPatch,
  demonstratePreferencesRmwRace,
} from "./prefsPatch.js";
import { patchWhatsNewPrefs } from "../lib/whatsNew.js";

describe("prefsPatch — no stale workspaceBoot overwrite", () => {
  it("biens/clients patch is minimal (no pendingAppointment / whatsNew)", () => {
    const patch = buildBiensClientsPrefsPatch({
      biens: [{ id: "b1" }],
      clients: [{ nom: "Ada" }],
    });
    expect(patch).toEqual({
      realEstate: { biens: [{ id: "b1" }] },
      clients: [{ nom: "Ada" }],
    });
    expect(Object.keys(patch).sort()).toEqual(["clients", "realEstate"]);
  });

  it("billing patch is minimal (only billing key)", () => {
    const billing = { chosenPlan: "pro_plus", choiceStatus: "selected" };
    const patch = buildBillingPrefsPatch(billing);
    expect(patch).toEqual({ billing });
    expect(Object.keys(patch)).toEqual(["billing"]);
  });

  it("concurrent writes: biens debounce does not wipe recent pendingAppointment", () => {
    const server = {
      clients: [{ nom: "Old" }],
      pendingAppointment: null,
      lastSeenVersion: "0.1.0",
    };
    // RDV confirmed first (fresh write)
    const afterRdv = mergePreferencesPatch(server, buildPendingAppointmentPrefsPatch({ id: "slot-1", heure: "10:00" }));
    expect(afterRdv.pendingAppointment.id).toBe("slot-1");

    // Later debounce of biens/clients must NOT re-spread stale boot prefs with null RDV
    const staleBootPrefs = { ...server, pendingAppointment: null, clients: [{ nom: "Old" }] };
    const badSpread = mergePreferencesPatch(afterRdv, {
      ...staleBootPrefs,
      realEstate: { biens: [{ id: "b1" }] },
      clients: [{ nom: "Ada" }],
    });
    // Demonstrate the defect pattern would wipe RDV:
    expect(badSpread.pendingAppointment).toBeNull();

    // Correct minimal patch preserves RDV via server merge
    const good = mergePreferencesPatch(
      afterRdv,
      buildBiensClientsPrefsPatch({ biens: [{ id: "b1" }], clients: [{ nom: "Ada" }] })
    );
    expect(good.pendingAppointment.id).toBe("slot-1");
    expect(good.clients[0].nom).toBe("Ada");
    expect(good.realEstate.biens[0].id).toBe("b1");
    expect(good.lastSeenVersion).toBe("0.1.0");
  });

  it("billing write with stale boot does not wipe RDV / What’s New / realEstate / clients", () => {
    const freshServer = {
      pendingAppointment: { id: "rdv-live" },
      whatsNewDismissedVersion: "0.1.2",
      realEstate: { biens: [{ id: "immo-1" }] },
      clients: [{ nom: "Kept" }],
      billing: { chosenPlan: "essentiel", choiceStatus: "selected" },
    };
    const staleBoot = {
      pendingAppointment: null,
      whatsNewDismissedVersion: undefined,
      realEstate: { biens: [] },
      clients: [],
      billing: { chosenPlan: "essentiel", choiceStatus: "selected" },
    };
    const nextBilling = { chosenPlan: "pro_plus", choiceStatus: "checkout_pending" };

    const bad = mergePreferencesPatch(freshServer, { ...staleBoot, billing: nextBilling });
    expect(bad.pendingAppointment).toBeNull();
    expect(bad.clients).toEqual([]);
    expect(bad.realEstate.biens).toEqual([]);

    const good = mergePreferencesPatch(freshServer, buildBillingPrefsPatch(nextBilling));
    expect(good.pendingAppointment.id).toBe("rdv-live");
    expect(good.whatsNewDismissedVersion).toBe("0.1.2");
    expect(good.realEstate.biens[0].id).toBe("immo-1");
    expect(good.clients[0].nom).toBe("Kept");
    expect(good.billing.chosenPlan).toBe("pro_plus");
    expect(good.billing.choiceStatus).toBe("checkout_pending");
  });

  it("What’s New dismiss survives independent biens write", () => {
    let prefs = {
      clients: [],
      pendingAppointment: { id: "r1" },
      lastSeenVersion: "0.1.0",
    };
    prefs = patchWhatsNewPrefs(prefs, { dismiss: true });
    expect(prefs.whatsNewDismissedVersion || prefs.lastSeenVersion).toBeTruthy();

    prefs = mergePreferencesPatch(
      prefs,
      buildBiensClientsPrefsPatch({ biens: [{ id: "immo" }], clients: prefs.clients })
    );
    expect(prefs.pendingAppointment.id).toBe("r1");
    expect(prefs.whatsNewDismissedVersion || prefs.lastSeenVersion).toBeTruthy();
  });

  it("independent prefs do not clobber each other (RDV then clients then whatsNew)", () => {
    let server = { theme: "light" };
    server = mergePreferencesPatch(server, buildPendingAppointmentPrefsPatch({ id: "a1" }));
    server = mergePreferencesPatch(server, buildBiensClientsPrefsPatch({ biens: [], clients: [{ nom: "Bob" }] }));
    server = patchWhatsNewPrefs(server, { touchActive: true });

    expect(server.pendingAppointment.id).toBe("a1");
    expect(server.clients[0].nom).toBe("Bob");
    expect(server.theme).toBe("light");
    expect(server.lastActiveAt).toBeTruthy();
  });

  it("reconnect-shaped merge: remote prefs + local biens patch stay coherent", () => {
    const remoteAfterReconnect = {
      pendingAppointment: { id: "kept-rdv" },
      whatsNewDismissedVersion: "0.1.1",
      clients: [{ nom: "Remote" }],
      realEstate: { biens: [{ id: "old" }] },
    };
    const localBiensWrite = buildBiensClientsPrefsPatch({
      biens: [{ id: "new" }],
      clients: [{ nom: "Local" }],
    });
    const merged = mergePreferencesPatch(remoteAfterReconnect, localBiensWrite);
    expect(merged.pendingAppointment.id).toBe("kept-rdv");
    expect(merged.whatsNewDismissedVersion).toBe("0.1.1");
    expect(merged.realEstate.biens[0].id).toBe("new");
    expect(merged.clients[0].nom).toBe("Local");
  });
});

describe("persistBillingPreferences — real save path (no React mount)", () => {
  it("calls upsertProfile with preferences containing only billing", async () => {
    const calls = [];
    const upsert = vi.fn(async (userId, patch) => {
      calls.push({ userId, patch });
    });
    const billing = { chosenPlan: "standard", choiceStatus: "selected" };
    await persistBillingPreferences(upsert, "user-1", billing);
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(calls[0].userId).toBe("user-1");
    expect(Object.keys(calls[0].patch.preferences)).toEqual(["billing"]);
    expect(calls[0].patch.preferences.billing).toEqual(billing);
    expect(calls[0].patch.preferences).not.toHaveProperty("pendingAppointment");
    expect(calls[0].patch.preferences).not.toHaveProperty("realEstate");
    expect(calls[0].patch.preferences).not.toHaveProperty("clients");
    expect(calls[0].patch.preferences).not.toHaveProperty("whatsNewDismissedVersion");
  });

  it("no-ops without userId (UI gate before persist)", async () => {
    const upsert = vi.fn();
    await persistBillingPreferences(upsert, "", { chosenPlan: "essentiel" });
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("upsertProfile JSONB RMW race (documented, not eliminated)", () => {
  it("concurrent billing + RDV from same base loses first writer’s key when second wins", () => {
    const base = {
      clients: [{ nom: "Ada" }],
      realEstate: { biens: [{ id: "b1" }] },
    };
    const race = demonstratePreferencesRmwRace(
      base,
      buildBillingPrefsPatch({ chosenPlan: "pro_plus", choiceStatus: "selected" }),
      buildPendingAppointmentPrefsPatch({ id: "slot-9" })
    );
    // Last writer (RDV) never saw billing — column rewrite drops it.
    expect(race.afterBLast.billing).toBeUndefined();
    expect(race.afterBLast.pendingAppointment.id).toBe("slot-9");
    expect(race.keysLostFromA).toContain("billing");
    expect(race.raceEliminated).toBe(false);
  });

  it("minimal patches still race — do not claim tip-side atomicity", () => {
    const base = { pendingAppointment: { id: "old" } };
    const race = demonstratePreferencesRmwRace(
      base,
      buildPendingAppointmentPrefsPatch({ id: "new-rdv" }),
      buildBiensClientsPrefsPatch({ biens: [{ id: "x" }], clients: [] })
    );
    expect(race.afterBLast.pendingAppointment.id).toBe("old"); // stale base, not "new-rdv"
    expect(race.raceEliminated).toBe(false);
  });
});
