/**
 * Wiring / source-contract tests for preferences save paths in jovatax-app.jsx.
 * Catches regressions where JSX reverts to spreading stale workspaceBoot.preferences
 * even when prefsPatch helpers remain correct in isolation.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildBiensClientsPrefsPatch,
  buildPendingAppointmentPrefsPatch,
  persistBillingPreferences,
} from "./prefsPatch.js";
import { demoLoadSyncOpts, demoClearSyncOpts } from "./demoSyncPolicy.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const appSrc = readFileSync(path.join(root, "jovatax-app.jsx"), "utf8");

describe("jovatax-app.jsx preferences wiring (source contract)", () => {
  it("imports persistBillingPreferences from prefsPatch", () => {
    expect(appSrc).toMatch(/persistBillingPreferences/);
    expect(appSrc).toMatch(/from\s+["']\.\/data\/prefsPatch\.js["']/);
  });

  it("billing saves go through persistBillingPreferences (Independance + Simplifie)", () => {
    const persistCalls = appSrc.match(/persistBillingPreferences\s*\(/g) || [];
    // Independance: persistBillingChoice + reconcile; Simplifie: persistBillingChoice
    expect(persistCalls.length).toBeGreaterThanOrEqual(3);
  });

  it("does not spread workspaceBoot.preferences into billing upserts", () => {
    // Classic defect: preferences: { ...prev|prefs, billing: … } with prev from boot
    expect(appSrc).not.toMatch(
      /preferences:\s*\{\s*\.\.\.(?:prev|prefs)\s*,\s*billing\s*:/
    );
    // Direct stale boot spread into preferences write
    expect(appSrc).not.toMatch(
      /preferences:\s*\{\s*\.\.\.(?:workspaceBoot\?\.preferences|workspaceBoot\.preferences)/
    );
  });

  it("biens/clients debounce uses buildBiensClientsPrefsPatch (not boot spread)", () => {
    expect(appSrc).toMatch(/buildBiensClientsPrefsPatch\s*\(/);
    const debounceBiensBlocks = appSrc.match(
      /buildBiensClientsPrefsPatch\(\{\s*biens[\s\S]*?\}\)/g
    );
    expect(debounceBiensBlocks?.length).toBeGreaterThanOrEqual(2); // Independance + Simplifie
  });

  it("RDV confirm/cancel uses buildPendingAppointmentPrefsPatch", () => {
    const rdvPatches = appSrc.match(/buildPendingAppointmentPrefsPatch\s*\(/g) || [];
    expect(rdvPatches.length).toBeGreaterThanOrEqual(2);
  });

  it("demo load / clear keep tip sync policy helpers", () => {
    expect(appSrc).toMatch(/demoLoadSyncOpts\s*\(/);
    expect(appSrc).toMatch(/demoClearSyncOpts\s*\(/);
    expect(appSrc).toMatch(/confirmDemoClear\s*\(/);
    expect(demoLoadSyncOpts().upsertOnly).toBe(true);
    expect(demoLoadSyncOpts().allowEmptyClear).toBe(false);
    expect(demoClearSyncOpts().allowEmptyClear).toBe(true);
  });
});

describe("save-path simulation — billing then biens then RDV (server merge shape)", () => {
  it("sequential minimal patches preserve all keys (happy path, no race)", async () => {
    /** @type {Record<string, any>} */
    let serverPrefs = {
      pendingAppointment: null,
      clients: [],
      realEstate: { biens: [] },
    };
    const upsert = async (_uid, patch) => {
      serverPrefs = {
        ...serverPrefs,
        ...(patch.preferences && typeof patch.preferences === "object" ? patch.preferences : {}),
      };
    };

    await persistBillingPreferences(upsert, "u1", {
      chosenPlan: "pro_plus",
      choiceStatus: "selected",
    });
    serverPrefs = {
      ...serverPrefs,
      ...buildBiensClientsPrefsPatch({
        biens: [{ id: "b1" }],
        clients: [{ nom: "Ada" }],
      }),
    };
    serverPrefs = {
      ...serverPrefs,
      ...buildPendingAppointmentPrefsPatch({ id: "rdv-1" }),
    };

    expect(serverPrefs.billing.chosenPlan).toBe("pro_plus");
    expect(serverPrefs.realEstate.biens[0].id).toBe("b1");
    expect(serverPrefs.clients[0].nom).toBe("Ada");
    expect(serverPrefs.pendingAppointment.id).toBe("rdv-1");
  });

  it("stale-boot billing spread would wipe sequential keys — wiring forbids that pattern", async () => {
    const fresh = {
      pendingAppointment: { id: "live" },
      clients: [{ nom: "X" }],
      realEstate: { biens: [{ id: "y" }] },
      whatsNewDismissedVersion: "0.2.0",
    };
    const staleBoot = {
      pendingAppointment: null,
      clients: [],
      realEstate: { biens: [] },
    };
    const wiped = { ...fresh, ...staleBoot, billing: { chosenPlan: "standard" } };
    expect(wiped.pendingAppointment).toBeNull();

    const calls = [];
    await persistBillingPreferences(
      async (uid, patch) => {
        calls.push(patch);
      },
      "u1",
      { chosenPlan: "standard", choiceStatus: "selected" }
    );
    const merged = { ...fresh, ...calls[0].preferences };
    expect(merged.pendingAppointment.id).toBe("live");
    expect(merged.clients[0].nom).toBe("X");
    expect(merged.realEstate.biens[0].id).toBe("y");
    expect(merged.whatsNewDismissedVersion).toBe("0.2.0");
    expect(merged.billing.chosenPlan).toBe("standard");
  });
});
