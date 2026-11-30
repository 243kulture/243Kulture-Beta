import { describe, expect, it } from "vitest";
import { shouldShowWhatsNew, patchWhatsNewPrefs } from "./whatsNew.js";
import { APP_VERSION } from "./appVersion.js";

describe("What’s New", () => {
  it("shows after weeks away on version bump", () => {
    const r = shouldShowWhatsNew({
      preferences: {
        lastSeenVersion: "0.1.0",
        lastActiveAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
      },
      now: Date.now(),
    });
    expect(r.show).toBe(true);
    expect(r.entries.length).toBeGreaterThan(0);
  });

  it("does not re-show after dismiss", () => {
    const r = shouldShowWhatsNew({
      preferences: {
        lastSeenVersion: "0.1.0",
        whatsNewDismissedVersion: APP_VERSION,
        lastActiveAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      },
    });
    expect(r.show).toBe(false);
    expect(r.reason).toBe("dismissed");
  });

  it("patch dismiss sets last_seen; touchActive alone does not", () => {
    const touch = patchWhatsNewPrefs({ clients: [{ id: 1 }], lastSeenVersion: "0.1.0" }, { touchActive: true });
    expect(touch.clients).toHaveLength(1);
    expect(touch.lastSeenVersion).toBe("0.1.0");
    expect(touch.lastActiveAt).toBeTruthy();
    const p = patchWhatsNewPrefs({ clients: [{ id: 1 }] }, { dismiss: true });
    expect(p.lastSeenVersion).toBe(APP_VERSION);
    expect(p.whatsNewDismissedVersion).toBe(APP_VERSION);
  });
});
