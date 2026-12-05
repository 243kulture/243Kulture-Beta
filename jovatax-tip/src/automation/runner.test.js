import { describe, expect, it, vi } from "vitest";
import { normalizeAutomationPrefs, runDailyAutomation, DEFAULT_AUTOMATION_PREFS } from "./runner.js";

describe("automation runner", () => {
  it("prefs défaut enabled + overdue", () => {
    expect(normalizeAutomationPrefs(null).enabled).toBe(true);
    expect(DEFAULT_AUTOMATION_PREFS.payment_reminders).toBe(false);
  });

  it("skipped si disabled", async () => {
    const r = await runDailyAutomation({
      plan: "pro_plus",
      prefs: { enabled: false },
      factures: [{ id: "1", statut: "en attente", echeance: "2020-01-01" }],
    });
    expect(r.status).toBe("skipped");
  });

  it("détecte overdue et ne marque pas sent sans email", async () => {
    vi.stubEnv("VITE_EMAIL_SEND_READY", "");
    const r = await runDailyAutomation({
      plan: "pro_plus",
      prefs: {
        enabled: true,
        overdue_detection: true,
        payment_reminders: true,
        fiscal_deadline_alerts: false,
        missing_docs_alerts: false,
        anomaly_scan: false,
      },
      factures: [{ id: "F1", statut: "en attente", echeance: "2020-01-01", clientEmail: "a@b.be" }],
      today: "2026-10-13",
    });
    expect(r.factures.find((f) => f.id === "F1").statut).toMatch(/retard|relance_bloquee/);
    const rem = r.steps.find((s) => s.kind === "payment_reminders");
    expect(rem.status).toBe("blocked");
    expect(rem.honesty).toBe("NOT_SENT");
    vi.unstubAllEnvs();
  });

  it("Essentiel : relances BLOCKED plan", async () => {
    const r = await runDailyAutomation({
      plan: "essentiel",
      prefs: { enabled: true, payment_reminders: true, overdue_detection: false },
      factures: [],
    });
    const rem = r.steps.find((s) => s.kind === "payment_reminders");
    expect(rem.reason).toBe("PLAN_REQUIRED");
  });
});
