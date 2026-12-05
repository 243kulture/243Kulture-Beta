import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { catalogCanUse, FEATURE_MIN_PLAN } from "./planCatalog.js";
import { mayUseAccountingData, personalizationLevel } from "./personalization.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("P1–P4 product — catalogue & migration", () => {
  it("accountant_exchange = pro_plus only", () => {
    expect(FEATURE_MIN_PLAN.accountant_exchange).toBe("pro_plus");
    expect(catalogCanUse("standard_plus", "accountant_exchange")).toBe(false);
    expect(catalogCanUse("pro_plus", "accountant_exchange")).toBe(true);
  });

  it("personalization accounting data full/advanced only", () => {
    expect(personalizationLevel("essentiel")).toBe("limited");
    expect(mayUseAccountingData("essentiel")).toBe(false);
    expect(mayUseAccountingData("standard")).toBe(false);
    expect(mayUseAccountingData("standard_plus")).toBe(true);
    expect(mayUseAccountingData("pro_plus")).toBe(true);
  });

  it("migration p1_p4 : invite/revoke/scopes/automation + revoke anon", () => {
    const sql = readFileSync(
      path.join(root, "supabase/migrations/20261013180000_jovatax_p1_p4_product.sql"),
      "utf8"
    );
    expect(sql).toMatch(/jovatax_invite_accountant/);
    expect(sql).toMatch(/jovatax_revoke_accountant_grant/);
    expect(sql).toMatch(/jovatax_accountant_has_scope/);
    expect(sql).toMatch(/share_scopes/);
    expect(sql).toMatch(/jovatax_accountant_access_log/);
    expect(sql).toMatch(/jovatax_automation_runs/);
    expect(sql).toMatch(/jovatax_assistant_action_history/);
    expect(sql).toMatch(/revoke all on function public\.jovatax_invite_accountant/);
    expect(sql).toMatch(/grant execute on function public\.jovatax_invite_accountant/);
    // Pro+ ≠ auto-share : scopes default false
    expect(sql).toMatch(/"invoices":false/);
  });

  it("delete-account purge tables P3/P4", () => {
    const del = readFileSync(path.join(root, "supabase/functions/delete-account/index.ts"), "utf8");
    expect(del).toMatch(/jovatax_automation_runs/);
    expect(del).toMatch(/jovatax_accountant_access_log/);
    expect(del).toMatch(/jovatax_assistant_action_history/);
  });
});
