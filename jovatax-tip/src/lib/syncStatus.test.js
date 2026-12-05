import { describe, expect, it, beforeEach } from "vitest";
import { getSyncStatus, setSyncStatus, reportEntityPhase } from "./syncStatus.js";

describe("syncStatus — never saved before confirm", () => {
  beforeEach(() => {
    setSyncStatus("idle");
  });

  it("marks saved only via reportEntityPhase saved", () => {
    reportEntityPhase("saving");
    expect(getSyncStatus().phase).toBe("saving");
    reportEntityPhase("saved", { upserts: 1 });
    expect(getSyncStatus().phase).toBe("saved");
    expect(getSyncStatus().detail.confirmed).toBe(true);
  });

  it("refuses saved when confirmed===false", () => {
    setSyncStatus("saved", { confirmed: false });
    expect(getSyncStatus().phase).toBe("error");
  });
});
