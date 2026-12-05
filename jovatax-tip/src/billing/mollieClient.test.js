import { describe, expect, it, vi } from "vitest";
import { startPremiumCheckout, fetchLatestBillingState } from "./mollieClient.js";

describe("mollieClient", () => {
  it("reste BLOCKED sans VITE_MOLLIE_READY", async () => {
    vi.stubEnv("VITE_MOLLIE_READY", "");
    const r = await startPremiumCheckout("http://localhost/");
    expect(r.blocked).toBe(true);
    vi.unstubAllEnvs();
  });

  it("fetchLatestBillingState ne fabrique pas de paid sans DB", async () => {
    const r = await fetchLatestBillingState("");
    expect(r.subscriptionStatus).toBeNull();
    expect(r.lastPaymentStatus).toBeNull();
  });
});
