import { describe, expect, it } from "vitest";
import { computeDashboard } from "../taxEngine.js";
import { computeNetDisponible } from "../netDisponible.js";
import { buildJovataxAlerts } from "../jovataxAlert.js";
import { createProfile } from "../profile.js";

describe("Net disponible", () => {
  it("masque le bloc chiffré si module indépendant inactif (salarié / particulier)", () => {
    const net = computeNetDisponible({ result: { aToi: 12_000, tva: 1, cotis: 2, impots: 3 } }, { selfEmployedModule: false });
    expect(net.hidden).toBe(true);
    expect(net.netDisponible).toBeUndefined();
    expect(net.disclaimer).toMatch(/indépendante/i);
    expect(net.disclaimer).toMatch(/IPP/i);
  });

  it("dérive net, réserves et disclaimer depuis le dashboard", () => {
    const dash = computeDashboard({
      factures: [{ ht: 1000, tva: 21, statut: "payée", date: "2026-07-01" }],
      depenses: [],
      cashStart: 5000,
      profile: createProfile({ "activity.taxpayerType": "independant", "identity.communalRate": 0.07 }),
      today: "2026-07-15",
    });
    const net = computeNetDisponible(dash);
    expect(net.netDisponible).toBe(dash.result.aToi);
    expect(net.reserves.total).toBeGreaterThan(0);
    expect(net.disclaimer).toMatch(/estimation/i);
    expect(net.confidenceStatus).toBeTruthy();
  });
});

describe("Jovatax Alert", () => {
  it("signale Peppol BLOCKED sans config", () => {
    const dash = computeDashboard({
      factures: [],
      depenses: [],
      cashStart: 1000,
      profile: createProfile({ "activity.taxpayerType": "independant" }),
    });
    const alerts = buildJovataxAlerts({
      dashboardRun: dash,
      factures: [{ id: "F-1", peppol: true, numeroEntreprise: "BE0123.456.789", statut: "en attente", ht: 100, tva: 21 }],
    });
    expect(alerts.some((a) => a.id === "alert_peppol_blocked" && a.status === "BLOCKED")).toBe(true);
  });

  it("signale facture en retard", () => {
    const dash = computeDashboard({ factures: [], depenses: [], cashStart: 0, profile: createProfile({}) });
    const alerts = buildJovataxAlerts({
      dashboardRun: dash,
      factures: [{ id: "F-9", statut: "en retard", client: "X", ht: 10, tva: 21 }],
    });
    expect(alerts.some((a) => a.kind === "cash")).toBe(true);
  });
});
