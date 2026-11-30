import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PLAN_CATALOG, MOLLIE_AMOUNT_TO_PLAN, resolveEffectivePlan } from "./planCatalog.js";
import { localReminderMark } from "./paymentReminders.js";
import { GDPR_OWNER_DELETE_TABLES } from "../data/workspace.js";
import { ALWAYS_CONFIRM_ACTIONS, prepareDelegationGrant, canAutoExecute, attemptSilentRenew } from "./delegation.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("beta final prep — plans canoniques", () => {
  it("4 plans : 0 / 8.99 / 29 / 119 — pas de Pro Entreprise 99€", () => {
    expect(PLAN_CATALOG.essentiel.prix).toBe(0);
    expect(PLAN_CATALOG.standard.prix).toBe(8.99);
    expect(PLAN_CATALOG.standard_plus.prix).toBe(29);
    expect(PLAN_CATALOG.pro_plus.prix).toBe(119);
    expect(Object.values(PLAN_CATALOG).some((p) => p.prix === 99)).toBe(false);
    expect(MOLLIE_AMOUNT_TO_PLAN["119.00"]).toBe("pro_plus");
    expect(MOLLIE_AMOUNT_TO_PLAN["99.00"]).toBeUndefined();
  });

  it("demo_toggle ne donne jamais un plan payant", () => {
    expect(resolveEffectivePlan({ plan: "pro_plus", plan_source: "demo_toggle" })).toBe("essentiel");
    expect(resolveEffectivePlan({ plan: "standard", plan_source: "mollie", subscription_status: "failed" })).toBe(
      "essentiel"
    );
  });
});

describe("beta final prep — relance honnête", () => {
  it("localReminderMark ne marque jamais relancée sans provider", () => {
    vi.stubEnv("VITE_EMAIL_SEND_READY", "");
    const r = localReminderMark({ plan: "pro_plus", invoiceId: "F-1", clientEmail: "a@b.be" });
    expect(r.status).toBe("BLOCKED");
    expect(r.invoiceStatus).toBe("relance_bloquee");
    expect(r.honestLabel).toMatch(/BLOCKED/i);
    vi.unstubAllEnvs();
  });
});

describe("beta final prep — délégation sensible", () => {
  it("actions sensibles toujours confirm + silent renew interdit", () => {
    expect(ALWAYS_CONFIRM_ACTIONS.has("start_payment")).toBe(true);
    expect(ALWAYS_CONFIRM_ACTIONS.has("send_peppol")).toBe(true);
    const prep = prepareDelegationGrant({ userId: "u", plan: "pro_plus" });
    const grant = {
      ...prep.preview,
      status: "active",
      consent: { ...prep.preview.consent, termsAcknowledged: true },
    };
    expect(canAutoExecute(grant, "start_payment").needsConfirm).toBe(true);
    expect(attemptSilentRenew(grant).ok).toBe(false);
  });
});

describe("beta final prep — GDPR + SQL hardening", () => {
  it("GDPR_OWNER_DELETE_TABLES inclut tables premium", () => {
    expect(GDPR_OWNER_DELETE_TABLES).toEqual(
      expect.arrayContaining([
        "jovatax_ai_exchanges",
        "jovatax_delegation_grants",
        "jovatax_delegation_actions",
        "jovatax_payment_reminders",
        "jovatax_reports",
        "jovatax_assistant_action_history",
        "jovatax_automation_runs",
        "jovatax_automation_prefs",
      ])
    );
  });

  it("migration beta_final_prep révoque write subscriptions + RPC log delegation", () => {
    const sql = readFileSync(
      path.join(root, "supabase/migrations/20261013150000_jovatax_beta_final_prep.sql"),
      "utf8"
    );
    expect(sql).toMatch(/drop policy if exists jovatax_subscriptions_write/);
    expect(sql).toMatch(/revoke insert, update, delete on public\.jovatax_subscriptions from authenticated/);
    expect(sql).toMatch(/failed.*expired|expired.*failed/);
    const premium = readFileSync(
      path.join(root, "supabase/migrations/20261013140000_jovatax_premium_plans.sql"),
      "utf8"
    );
    expect(premium).toMatch(/jovatax_log_delegation_action/);
    expect(premium).toMatch(/jovatax_consume_ai_exchange/);
    const del = readFileSync(path.join(root, "supabase/functions/delete-account/index.ts"), "utf8");
    expect(del).toMatch(/jovatax_ai_exchanges/);
    expect(del).toMatch(/jovatax_delegation_actions/);
  });

  it("migration e2e_rpc_anon_revoke retire EXECUTE anon sur RPCs sensibles", () => {
    const sql = readFileSync(
      path.join(root, "supabase/migrations/20261013160000_jovatax_e2e_rpc_anon_revoke.sql"),
      "utf8"
    );
    expect(sql).toMatch(/jovatax_consume_ai_exchange/);
    expect(sql).toMatch(/jovatax_create_delegation/);
    expect(sql).toMatch(/revoke all on function public\.jovatax_consume_ai_exchange\(text, text\) from public, anon/);
    expect(sql).toMatch(/grant execute on function public\.jovatax_consume_ai_exchange\(text, text\) to authenticated/);
  });
});
