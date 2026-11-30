import { describe, expect, it } from "vitest";
import { canTransitionPeppol, isProvenNetworkSubmission, mapApResponseToStatus } from "./stateMachine.js";

describe("Peppol state machine", () => {
  it("refuse submitted sans apMessageId", () => {
    expect(isProvenNetworkSubmission("submitted", undefined)).toBe(false);
    expect(isProvenNetworkSubmission("submitted", "MSG-1")).toBe(true);
  });

  it("map AP success", () => {
    const m = mapApResponseToStatus({ ok: true, apMessageId: "X" });
    expect(m.status).toBe("submitted");
  });

  it("transitions autorisées", () => {
    expect(canTransitionPeppol("ready_to_send", "submitting")).toBe(true);
    expect(canTransitionPeppol("delivered", "submitting")).toBe(false);
  });
});
