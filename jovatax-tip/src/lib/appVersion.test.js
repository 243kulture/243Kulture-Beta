import { describe, expect, it } from "vitest";
import { compareSemver, decideVersionAction, APP_VERSION, updateChannelCopy } from "./appVersion.js";

describe("app versioning", () => {
  it("compareSemver", () => {
    expect(compareSemver("0.1.0", "0.1.1")).toBeLessThan(0);
    expect(compareSemver("0.1.1", "0.1.1")).toBe(0);
  });

  it("force when below min_supported", () => {
    const d = decideVersionAction(
      {
        current_version: "0.2.0",
        min_supported_version: "0.2.0",
        published_at: "2026-11-30",
        availability: "available",
        changelog: [],
        severity: "info",
      },
      "0.1.0"
    );
    expect(d.action).toBe("force");
  });

  it("soft continue when compatible but behind", () => {
    const d = decideVersionAction(
      {
        current_version: "0.1.2",
        min_supported_version: "0.1.0",
        published_at: "2026-11-30",
        availability: "available",
        changelog: [{ type: "fix", text: "x" }],
        severity: "soft",
      },
      APP_VERSION
    );
    expect(d.action).toBe("soft");
    expect(d.channel === "web" || d.channel === "native").toBe(true);
  });

  it("ok without policy (migration not applied)", () => {
    expect(decideVersionAction(null, APP_VERSION).action).toBe("ok");
  });

  it("distinguishes web vs native copy", () => {
    const web = updateChannelCopy({ action: "force", channel: "web", appVersion: "0.1.0", policy: null, reason: "x" });
    const native = updateChannelCopy({ action: "force", channel: "native", appVersion: "0.1.0", policy: null, reason: "x" });
    expect(web.body).toMatch(/service worker|web/i);
    expect(native.body).toMatch(/APK|store/i);
  });
});
