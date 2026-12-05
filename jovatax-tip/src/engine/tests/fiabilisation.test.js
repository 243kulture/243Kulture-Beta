import { describe, it, expect } from "vitest";
import { KNOWLEDGE_BASE, CONFLICTS } from "../kb/index.js";
import { createRun } from "../core/run.js";
import { socialContributions, computeDashboard } from "../taxEngine.js";
import { computeVatReturn } from "../engines/vatEngine.js";
import { computeAdvancePayments } from "../advancePayments.js";
import { createProfile } from "../profile.js";

describe("fiabilité — conflits documentés", () => {
  it("16 RULE_CONFLICT répertoriés", () => {
    expect(CONFLICTS.filter((c) => c.type === "RULE_CONFLICT")).toHaveLength(16);
  });

  it.each(
    KNOWLEDGE_BASE.filter((r) => (r.conflicts?.length ?? 0) > 0 && (r.confidence === "LOW" || r.requiresVerification)).map((r) => [r.id])
  )("règle sensible %s : jamais CONFIRMED si utilisée seule", (id) => {
    const run = createRun("Fiabilisation", {}, { taxYear: 2025 });
    run.rule(id);
    const out = run.finish({});
    expect(out.confidence.status).not.toBe("CONFIRMED");
  });

  it("cotisations sociales : ESTIMATE, pas CONFIRMED", () => {
    const r = socialContributions(50000);
    expect(r.confidence.status).toBe("ESTIMATE");
    expect(r.confidence.status).not.toBe("CONFIRMED");
  });

  it("déclaration TVA avec règles 2015 : pas CONFIRMED", () => {
    const r = computeVatReturn({
      invoices: [{ ht: 1000, tauxTva: 21 }],
      expenses: [{ ttc: 121, tva: 21, categorie: "bureau" }],
      annualTurnover: 80000,
      date: "2026-07-15",
    });
    expect(r.confidence.status).not.toBe("CONFIRMED");
  });

  it("tableau de bord indépendant : pas CONFIRMED sans profil complet", () => {
    const d = computeDashboard({
      factures: [{ ht: 5000, tva: 21, statut: "payée" }],
      depenses: [],
      cashStart: 1000,
      profile: createProfile({ "activity.taxpayerType": "independant" }),
      today: "2026-10-01",
    });
    expect(d.confidence.status).not.toBe("CONFIRMED");
  });

  it("versements anticipés : stub sans montant inventé", () => {
    const r = computeAdvancePayments({ taxYear: 2025 });
    expect(r.result.implemented).toBe(false);
    expect(r.result.amountDue).toBeNull();
    expect(r.confidence.status).toBe("MISSING_INFORMATION");
  });
});
