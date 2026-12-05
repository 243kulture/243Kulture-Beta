import { describe, expect, it } from "vitest";
import {
  resolveCabinetRoles,
  canAccessCabinetDashboard,
  hasCabinetRole,
  planImpliesAccountant,
  isAccountantRole,
  mapBetaRoleToCabinet,
  cabinetRoleLabel,
  CABINET_ROLES,
} from "./roles.js";

describe("cabinet roles — reuse auth/memberships", () => {
  it("exposes the four product roles", () => {
    expect(CABINET_ROLES).toEqual([
      "SUPER_ADMIN",
      "ACCOUNTANT",
      "CLIENT",
      "FUTURE_ACCOUNTANT_TEAM",
    ]);
  });

  it("maps beta admin → SUPER_ADMIN, never tester", () => {
    expect(mapBetaRoleToCabinet("admin")).toBe("SUPER_ADMIN");
    expect(mapBetaRoleToCabinet("tester")).toBeNull();
  });

  it("ACCOUNTANT comes from active grants, not plan", () => {
    expect(isAccountantRole({ activeAccountantGrants: 2, plan: "essentiel" })).toBe(true);
    expect(isAccountantRole({ activeAccountantGrants: 0, plan: "pro_plus" })).toBe(false);
    expect(planImpliesAccountant("pro_plus")).toBe(false);
    expect(planImpliesAccountant("entreprise")).toBe(false);
  });

  it("resolve: admin + grants → SUPER_ADMIN + ACCOUNTANT + CLIENT", () => {
    const roles = resolveCabinetRoles({
      authenticated: true,
      betaRole: "admin",
      activeAccountantGrants: 1,
      ownsClientDossier: true,
    });
    expect(roles).toContain("SUPER_ADMIN");
    expect(roles).toContain("ACCOUNTANT");
    expect(roles).toContain("CLIENT");
    expect(roles).not.toContain("FUTURE_ACCOUNTANT_TEAM");
  });

  it("FUTURE_ACCOUNTANT_TEAM only with explicit team memberships", () => {
    const none = resolveCabinetRoles({ authenticated: true, teamMemberships: 0 });
    expect(none).not.toContain("FUTURE_ACCOUNTANT_TEAM");
    const yes = resolveCabinetRoles({ authenticated: true, teamMemberships: 2 });
    expect(yes).toContain("FUTURE_ACCOUNTANT_TEAM");
  });

  it("unauthenticated → no roles", () => {
    expect(resolveCabinetRoles({ authenticated: false, betaRole: "admin" })).toEqual([]);
  });

  it("cabinet dashboard access for ACCOUNTANT / SUPER_ADMIN", () => {
    expect(canAccessCabinetDashboard(["ACCOUNTANT", "CLIENT"])).toBe(true);
    expect(canAccessCabinetDashboard(["SUPER_ADMIN", "CLIENT"])).toBe(true);
    expect(canAccessCabinetDashboard(["CLIENT"])).toBe(false);
    expect(hasCabinetRole(["CLIENT"], "ACCOUNTANT")).toBe(false);
  });

  it("hide-grey labels for testers", () => {
    expect(cabinetRoleLabel("ACCOUNTANT")).toBe("Comptable");
    expect(cabinetRoleLabel("ACCOUNTANT", { showInternal: true })).toBe("ACCOUNTANT");
  });
});
