import { describe, expect, it, vi } from "vitest";
import { generateUserReports, buildReportDataset, generateExcelCsv, generatePdfReport } from "./reports.js";
import {
  preparePaymentReminder,
  detectPaymentStatus,
  wouldDuplicateReminder,
} from "./paymentReminders.js";
import { buildPersonalizationContext, personalizationForPlan } from "./personalization.js";

describe("reports Excel+PDF", () => {
  it("bloque Essentiel", () => {
    const r = generateUserReports({
      plan: "essentiel",
      period: { from: "2026-01-01", to: "2026-12-31" },
      factures: [{ id: "1", date: "2026-06-01", ttc: 100 }],
    });
    expect(r.ok).toBe(false);
  });

  it("génère CSV + PDF depuis données user (Pro+)", () => {
    const r = generateUserReports({
      plan: "pro_plus",
      period: { from: "2026-01-01", to: "2026-12-31" },
      factures: [{ id: "f1", date: "2026-03-01", ttc: 121, ht: 100, tva: 21, client: "A" }],
      depenses: [{ id: "d1", date: "2026-03-02", ttc: 50, marchand: "B" }],
    });
    expect(r.ok).toBe(true);
    expect(r.excel.ok).toBe(true);
    expect(r.excel.content).toContain("facture");
    expect(r.pdf.ok).toBe(true);
    expect(r.pdf.content.startsWith("%PDF")).toBe(true);
    expect(r.meta.limits[0]).toMatch(/pas une déclaration/i);
  });

  it("filtre hors période", () => {
    const ds = buildReportDataset({
      plan: "standard_plus",
      period: { from: "2026-01-01", to: "2026-01-31" },
      factures: [
        { id: "in", date: "2026-01-15", ttc: 10 },
        { id: "out", date: "2026-02-01", ttc: 99 },
      ],
    });
    expect(ds.meta.counts.invoices).toBe(1);
    const csv = generateExcelCsv(ds);
    expect(csv.content).toContain("in");
    expect(csv.content).not.toContain("out");
    expect(generatePdfReport(ds).ok).toBe(true);
  });
});

describe("payment reminders & tracking honesty", () => {
  it("BLOCKED sans provider email", () => {
    vi.stubEnv("VITE_EMAIL_SEND_READY", "");
    const r = preparePaymentReminder({
      plan: "pro_plus",
      invoiceId: "f1",
      clientEmail: "a@b.be",
    });
    expect(r.status).toBe("BLOCKED");
    expect(r.reason).toBe("NO_EMAIL_PROVIDER");
    vi.unstubAllEnvs();
  });

  it("prévention doublon relance", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    expect(
      wouldDuplicateReminder([{ invoiceId: "f1", sentAt: "2026-06-01T10:00:00Z" }], "f1", now, 48)
    ).toBe(true);
    expect(
      wouldDuplicateReminder([{ invoiceId: "f1", sentAt: "2026-05-01T10:00:00Z" }], "f1", now, 48)
    ).toBe(false);
  });

  it("ne revendique pas paiement sans source fiable", () => {
    vi.stubEnv("VITE_BANK_PSD2_READY", "");
    const r = detectPaymentStatus({
      plan: "pro_plus",
      invoiceId: "f1",
      jovataxPayments: [],
    });
    expect(r.paid).toBe(false);
    expect(r.limits).toBe("BLOCKED_BANK_VERIFY");
    const paid = detectPaymentStatus({
      plan: "pro_plus",
      invoiceId: "f1",
      jovataxPayments: [{ invoiceId: "f1", status: "paid", source: "jovatax_manual" }],
    });
    expect(paid.paid).toBe(true);
    expect(paid.source).toBe("jovatax_payment_data");
    vi.unstubAllEnvs();
  });

  it("refuse hors Pro+", () => {
    expect(preparePaymentReminder({ plan: "standard", invoiceId: "x" }).reason).toBe("PLAN_REQUIRED");
  });
});

describe("personalization", () => {
  it("niveaux par plan", () => {
    expect(personalizationForPlan("essentiel").level).toBe("limited");
    expect(personalizationForPlan("standard").level).toBe("light");
    expect(personalizationForPlan("standard_plus").usesAccountingData).toBe(true);
    expect(personalizationForPlan("pro_plus").level).toBe("advanced");
  });

  it("mémoire ≠ ledger + ask si manquant", () => {
    const ctx = buildPersonalizationContext({
      plan: "standard_plus",
      profile: { "activity.taxpayerType": { value: "independant" } },
      memory: { confirmed_facts: { x: 1 } },
      accounting: { factures: [{}], depenses: [] },
    });
    expect(ctx.disclaimer).toMatch(/≠/);
    expect(ctx.accountingSummary.invoiceCount).toBe(1);
    expect(ctx.confidencePolicy).toMatch(/CONFIRMED/);
  });
});
