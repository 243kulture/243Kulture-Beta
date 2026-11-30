import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveEffectivePlan } from "./planCatalog.js";
import {
  billingStatusCopy,
  buildBillingChoice,
  reconcileChoiceWithActive,
} from "./planChoice.js";
import { ADMIN_PLAN_GRANT_MESSAGES } from "./adminPlanGrant.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migration = readFileSync(
  path.join(root, "supabase/migrations/20261017130000_jovatax_admin_plan_grants.sql"),
  "utf8"
);

describe("admin Pro test — droits & honesty", () => {
  it("T1: admin + pro_plus → pro_plus ; default + pro_plus → essentiel", () => {
    expect(resolveEffectivePlan({ plan: "pro_plus", plan_source: "admin" })).toBe("pro_plus");
    expect(resolveEffectivePlan({ plan: "pro_plus", plan_source: "default" })).toBe("essentiel");
  });

  it("admin survit à un abonnement Mollie cancelled (aligné RPC)", () => {
    expect(
      resolveEffectivePlan({
        plan: "pro_plus",
        plan_source: "admin",
        subscription_status: "cancelled",
      })
    ).toBe("pro_plus");
    expect(
      resolveEffectivePlan({
        plan: "pro_plus",
        plan_source: "mollie",
        subscription_status: "cancelled",
      })
    ).toBe("essentiel");
  });

  it("T2: copy « Pro test bêta » ≠ Abonnement actif", () => {
    const copy = billingStatusCopy({
      activePlan: "pro_plus",
      choice: buildBillingChoice({ chosenPlan: "pro_plus", choiceStatus: "active", testAccess: true }),
      persistence: true,
      mollieReady: false,
      planSource: "admin",
    });
    expect(copy.badgeLabel).toBe("Pro test bêta");
    expect(copy.detail).toMatch(/aucun paiement/i);
    expect(copy.detail).not.toMatch(/Abonnement actif/i);
    expect(copy.testAccess).toBe(true);

    const paid = billingStatusCopy({
      activePlan: "pro_plus",
      choice: buildBillingChoice({ chosenPlan: "pro_plus", choiceStatus: "active" }),
      persistence: true,
      mollieReady: true,
      planSource: "mollie",
    });
    expect(paid.detail).toMatch(/Abonnement actif/i);
    expect(paid.testAccess).toBe(false);
  });

  it("T3: reconcile admin n’écrit pas lastPaymentStatus paid", () => {
    const next = reconcileChoiceWithActive(
      buildBillingChoice({ chosenPlan: "pro_plus", choiceStatus: "selected" }),
      "pro_plus",
      null,
      { planSource: "admin" }
    );
    expect(next.choiceStatus).toBe("active");
    expect(next.testAccess).toBe(true);
    expect(next.lastPaymentStatus).toBeNull();
  });

  it("régression Essentiel : chosen Pro+ sans grant ni Mollie → pending", () => {
    const copy = billingStatusCopy({
      activePlan: "essentiel",
      choice: buildBillingChoice({ chosenPlan: "pro_plus", choiceStatus: "selected" }),
      persistence: true,
      mollieReady: false,
      planSource: "default",
    });
    expect(copy.detail).toMatch(/Choix enregistré/i);
    expect(copy.badgeLabel).toBe("Essentiel");
    expect(copy.testAccess).toBe(false);
  });
});

describe("admin Pro test — migration SQL", () => {
  it("crée audit + RPCs grant/revoke + liste + honesty paid/testAccess", () => {
    expect(migration).toMatch(/jovatax_plan_admin_grants/);
    expect(migration).toMatch(/jovatax_admin_grant_plan/);
    expect(migration).toMatch(/jovatax_admin_revoke_plan/);
    expect(migration).toMatch(/jovatax_admin_list_beta_plan_targets/);
    expect(migration).toMatch(/jovatax\.admin_grant/);
    expect(migration).toMatch(/'paid',\s*eff <> 'essentiel' and src = 'mollie'/);
    expect(migration).toMatch(/'testAccess',\s*eff <> 'essentiel' and src = 'admin'/);
    expect(migration).toMatch(/raise exception 'forbidden'/);
    expect(migration).toMatch(/raise exception 'not_beta_member'/);
    expect(migration).toMatch(/raise exception 'target_not_active'/);
    expect(migration).toMatch(/raise exception 'mollie_plan_protected'/);
    expect(migration).toMatch(/plan_source = 'admin'/);
    expect(migration).toMatch(/plan = 'essentiel'/);
    expect(migration).toMatch(/plan_source = 'default'/);
    // Ne pas toucher Mollie / inventer paiement
    expect(migration).not.toMatch(/jovatax_mollie_payments/);
    expect(migration).not.toMatch(/mollie-checkout/);
  });

  it("messages UI honnêtes exportés", () => {
    expect(ADMIN_PLAN_GRANT_MESSAGES.GRANT_OK).toMatch(/aucun paiement/i);
    expect(ADMIN_PLAN_GRANT_MESSAGES.REVOKE_OK).toMatch(/intacts/i);
  });
});

describe("L0 A3.a — mock client ≠ preuve PG (FORBIDDEN mapping)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("mock rpc forbidden → reason FORBIDDEN (ne valide PAS la sécu Postgres)", async () => {
    const rpc = vi.fn(async (name, args) => {
      expect(name).toBe("jovatax_admin_grant_plan");
      expect(args.p_target_user_id).toBe("u-non-admin-target");
      return { data: null, error: { message: "forbidden" } };
    });
    vi.doMock("../lib/supabase.js", () => ({
      isSupabaseConfigured: () => true,
      getSupabase: () => ({ rpc }),
    }));
    const { grantBetaTestPlan } = await import("./adminPlanGrant.js");
    const denied = await grantBetaTestPlan({
      targetUserId: "u-non-admin-target",
      plan: "pro_plus",
      reason: "l0-a3a-mock",
    });
    expect(denied.ok).toBe(false);
    expect(denied.reason).toBe("FORBIDDEN");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe("admin Pro test — client RPC wrappers (mock)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("non-admin → FORBIDDEN ; grant OK mappe testAccess", async () => {
    const rpc = vi.fn(async (name) => {
      if (name === "jovatax_admin_grant_plan") {
        return { data: null, error: { message: "forbidden" } };
      }
      return { data: null, error: { message: "unexpected" } };
    });
    vi.doMock("../lib/supabase.js", () => ({
      isSupabaseConfigured: () => true,
      getSupabase: () => ({ rpc }),
    }));
    const { grantBetaTestPlan } = await import("./adminPlanGrant.js");
    const denied = await grantBetaTestPlan({ targetUserId: "u-tester" });
    expect(denied.ok).toBe(false);
    expect(denied.reason).toBe("FORBIDDEN");

    rpc.mockImplementationOnce(async () => ({
      data: { ok: true, plan: "pro_plus", source: "admin", testAccess: true, paid: false, grantId: "g1" },
      error: null,
    }));
    // Re-import won't rebind — call again with fresh mock via same module
    vi.resetModules();
    const rpc2 = vi.fn(async () => ({
      data: { ok: true, plan: "pro_plus", source: "admin", testAccess: true, paid: false, grantId: "g1" },
      error: null,
    }));
    vi.doMock("../lib/supabase.js", () => ({
      isSupabaseConfigured: () => true,
      getSupabase: () => ({ rpc: rpc2 }),
    }));
    const mod = await import("./adminPlanGrant.js");
    const ok = await mod.grantBetaTestPlan({ targetUserId: "u-tester", reason: "smoke" });
    expect(ok.ok).toBe(true);
    expect(ok.testAccess).toBe(true);
    expect(ok.paid).toBe(false);
    expect(ok.source).toBe("admin");
  });

  it("revoke mappe essentiel/default sans paid", async () => {
    vi.resetModules();
    const rpc = vi.fn(async () => ({
      data: { ok: true, plan: "essentiel", source: "default", testAccess: false, paid: false },
      error: null,
    }));
    vi.doMock("../lib/supabase.js", () => ({
      isSupabaseConfigured: () => true,
      getSupabase: () => ({ rpc }),
    }));
    const { revokeBetaTestPlan } = await import("./adminPlanGrant.js");
    const r = await revokeBetaTestPlan({ targetUserId: "u-tester" });
    expect(r.ok).toBe(true);
    expect(r.plan).toBe("essentiel");
    expect(r.testAccess).toBe(false);
    expect(r.paid).toBe(false);
  });
});
