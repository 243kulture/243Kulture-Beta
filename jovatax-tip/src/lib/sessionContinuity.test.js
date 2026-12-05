import { describe, expect, it } from "vitest";
import {
  inspectAuthPersistenceConfig,
  simulateReconnectAfterDays,
  RECONNECT_SCENARIOS,
} from "./sessionContinuity.js";

describe("session continuity 14/30/90 (simulated)", () => {
  it("auth client options persist+refresh+pkce", async () => {
    const cfg = await inspectAuthPersistenceConfig();
    expect(cfg.persistSession).toBe(true);
    expect(cfg.autoRefreshToken).toBe(true);
    expect(cfg.flowType).toBe("pkce");
    expect(cfg.dashboardJwtTtl).toBe("HUMAN_DASHBOARD_NOT_VERIFIED");
  });

  it("J+14 session plausible; data intact; session≠data loss", () => {
    const s = simulateReconnectAfterDays({ days: 14, refreshValidDays: 30 });
    expect(s.sessionAlive).toBe(true);
    expect(s.dataIntact).toBe(true);
    expect(s.sessionExpiredMeansDataLoss).toBe(false);
  });

  it("J+30 boundary — re-login possible; account+data intact", () => {
    const s = simulateReconnectAfterDays({ days: 30, refreshValidDays: 30 });
    expect(s.sessionAlive).toBe(true);
    expect(s.accountIntact).toBe(true);
    expect(s.dataIntact).toBe(true);
  });

  it("J+90 session expired; account+data intact", () => {
    const s = simulateReconnectAfterDays({ days: 90, refreshValidDays: 30 });
    expect(s.sessionAlive).toBe(false);
    expect(s.needsPasswordLogin).toBe(true);
    expect(s.accountIntact).toBe(true);
    expect(s.dataIntact).toBe(true);
    expect(s.sessionExpiredMeansDataLoss).toBe(false);
  });

  it("bundles three scenarios", () => {
    expect(RECONNECT_SCENARIOS).toHaveLength(3);
    expect(RECONNECT_SCENARIOS[2].days).toBe(90);
  });
});
