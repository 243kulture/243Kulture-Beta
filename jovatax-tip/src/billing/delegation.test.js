import { describe, expect, it } from "vitest";
import {
  prepareDelegationGrant,
  activateDelegationGrant,
  revokeDelegationGrant,
  refreshGrantStatus,
  canAutoExecute,
  attemptSilentRenew,
  ALWAYS_CONFIRM_ACTIONS,
} from "./delegation.js";

describe("Pro+ delegation", () => {
  it("refuse hors Pro+", () => {
    const r = prepareDelegationGrant({ userId: "u1", plan: "standard_plus" });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("PLAN_REQUIRED");
  });

  it("prépare 1h avec consent preview", () => {
    const r = prepareDelegationGrant({
      userId: "u1",
      plan: "pro_plus",
      durationMinutes: 60,
      taskCategories: ["analyze_dossier"],
    });
    expect(r.ok).toBe(true);
    expect(r.preview.consent.durationMinutes).toBe(60);
    expect(r.legalNotice).toMatch(/brouillon/i);
  });

  it("activation exige tous les confirms", () => {
    const prep = prepareDelegationGrant({ userId: "u1", plan: "pro_plus" });
    const fail = activateDelegationGrant(prep.preview, {
      termsAcknowledged: true,
      confirmDuration: true,
      confirmCategories: false,
      confirmDataAccess: true,
      confirmAutoActions: true,
      confirmStillNeedConfirm: true,
      confirmFinancialLimits: true,
      confirmRevoke: true,
    });
    expect(fail.ok).toBe(false);
    const ok = activateDelegationGrant(prep.preview, {
      termsAcknowledged: true,
      confirmDuration: true,
      confirmCategories: true,
      confirmDataAccess: true,
      confirmAutoActions: true,
      confirmStillNeedConfirm: true,
      confirmFinancialLimits: true,
      confirmRevoke: true,
    });
    expect(ok.ok).toBe(true);
    expect(ok.grant.status).toBe("active");
  });

  it("expire automatiquement", () => {
    const prep = prepareDelegationGrant({ userId: "u1", plan: "pro_plus", durationMinutes: 60 });
    const { grant } = activateDelegationGrant(prep.preview, {
      termsAcknowledged: true,
      confirmDuration: true,
      confirmCategories: true,
      confirmDataAccess: true,
      confirmAutoActions: true,
      confirmStillNeedConfirm: true,
      confirmFinancialLimits: true,
      confirmRevoke: true,
      now: new Date("2026-01-01T10:00:00Z"),
    });
    const expired = refreshGrantStatus(grant, new Date("2026-01-01T12:00:00Z"));
    expect(expired.status).toBe("expired");
  });

  it("révocation immédiate bloque nouvelles actions", () => {
    const prep = prepareDelegationGrant({ userId: "u1", plan: "pro_plus" });
    const { grant } = activateDelegationGrant(prep.preview, {
      termsAcknowledged: true,
      confirmDuration: true,
      confirmCategories: true,
      confirmDataAccess: true,
      confirmAutoActions: true,
      confirmStillNeedConfirm: true,
      confirmFinancialLimits: true,
      confirmRevoke: true,
    });
    const revoked = revokeDelegationGrant(grant);
    expect(canAutoExecute(revoked, "analyze_dossier", { category: "analyze_dossier" }).allowed).toBe(false);
  });

  it("actions sensibles toujours confirm même avec grant", () => {
    const prep = prepareDelegationGrant({ userId: "u1", plan: "pro_plus" });
    const { grant } = activateDelegationGrant(prep.preview, {
      termsAcknowledged: true,
      confirmDuration: true,
      confirmCategories: true,
      confirmDataAccess: true,
      confirmAutoActions: true,
      confirmStillNeedConfirm: true,
      confirmFinancialLimits: true,
      confirmRevoke: true,
    });
    for (const kind of ["start_payment", "tax_filing", "change_bank_details", "issue_invoice"]) {
      expect(ALWAYS_CONFIRM_ACTIONS.has(kind)).toBe(true);
      const g = canAutoExecute(grant, kind);
      expect(g.allowed).toBe(false);
      expect(g.needsConfirm).toBe(true);
    }
  });

  it("interdit renouvellement silencieux", () => {
    const prep = prepareDelegationGrant({ userId: "u1", plan: "pro_plus" });
    const { grant } = activateDelegationGrant(prep.preview, {
      termsAcknowledged: true,
      confirmDuration: true,
      confirmCategories: true,
      confirmDataAccess: true,
      confirmAutoActions: true,
      confirmStillNeedConfirm: true,
      confirmFinancialLimits: true,
      confirmRevoke: true,
    });
    expect(attemptSilentRenew(grant).ok).toBe(false);
  });

  it("refuse catégories hors autorisation", () => {
    const prep = prepareDelegationGrant({
      userId: "u1",
      plan: "pro_plus",
      taskCategories: ["analyze_dossier"],
    });
    const { grant } = activateDelegationGrant(prep.preview, {
      termsAcknowledged: true,
      confirmDuration: true,
      confirmCategories: true,
      confirmDataAccess: true,
      confirmAutoActions: true,
      confirmStillNeedConfirm: true,
      confirmFinancialLimits: true,
      confirmRevoke: true,
    });
    expect(canAutoExecute(grant, "unknown_task", { category: "unknown_task" }).reason).toBe(
      "OUTSIDE_AUTHORIZED_CATEGORIES"
    );
  });
});
