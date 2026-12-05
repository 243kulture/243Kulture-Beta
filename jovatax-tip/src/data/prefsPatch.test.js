import { describe, expect, it } from "vitest";
import {
  buildBiensClientsPrefsPatch,
  buildPendingAppointmentPrefsPatch,
  mergePreferencesPatch,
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
