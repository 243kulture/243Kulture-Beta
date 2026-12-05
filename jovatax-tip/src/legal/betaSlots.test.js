import { describe, expect, it } from "vitest";
import {
  BETA_MAX_ADMINS,
  BETA_MAX_EXTERNAL_TESTERS,
  BETA_TOTAL_CAPACITY,
  buildLocalBetaRoster,
  canAllocateBetaSlot,
  countBetaSlots,
  deriveInviteStatus,
} from "./betaSlots.js";
import { validateInviteRedemption } from "./betaInvite.js";

describe("PRIVATE BETA slots (10 + 1 admin)", () => {
  it("fixe la capacité à 10 testeurs externes + 1 admin", () => {
    expect(BETA_MAX_EXTERNAL_TESTERS).toBe(10);
    expect(BETA_MAX_ADMINS).toBe(1);
    expect(BETA_TOTAL_CAPACITY).toBe(11);
  });

  it("compte INVITED et ACTIVE, ignore DISABLED", () => {
    const counts = countBetaSlots([
      { role: "admin", status: "ACTIVE" },
      { role: "tester", status: "INVITED" },
      { role: "tester", status: "ACTIVE" },
      { role: "tester", status: "DISABLED" },
      { role: "tester", revoked_at: "2026-01-01T00:00:00.000Z" },
    ]);
    expect(counts.adminsUsed).toBe(1);
    expect(counts.testersUsed).toBe(2);
    expect(counts.testersRemaining).toBe(8);
    expect(counts.adminsRemaining).toBe(0);
  });

  it("refuse un 11e testeur et un 2e admin", () => {
    const fullTesters = Array.from({ length: 10 }, () => ({ role: "tester", status: "INVITED" }));
    const full = countBetaSlots([...fullTesters, { role: "admin", status: "ACTIVE" }]);
    expect(canAllocateBetaSlot("tester", full)).toBe(false);
    expect(canAllocateBetaSlot("admin", full)).toBe(false);
    expect(canAllocateBetaSlot("tester", countBetaSlots(fullTesters.slice(0, 9)))).toBe(true);
  });

  it("dérive INVITED / ACTIVE / DISABLED", () => {
    expect(deriveInviteStatus({ status: "INVITED" })).toBe("INVITED");
    expect(deriveInviteStatus({ redeemed_by: "u1" })).toBe("ACTIVE");
    expect(deriveInviteStatus({ revoked_at: "2026-01-01" })).toBe("DISABLED");
    expect(deriveInviteStatus({ status: "DISABLED" })).toBe("DISABLED");
  });
});

describe("validateInviteRedemption — états INVITED/ACTIVE/DISABLED", () => {
  const base = {
    email: "test@example.com",
    expires_at: "2099-01-01T00:00:00.000Z",
    revoked_at: null,
    redeemed_by: null,
    status: "INVITED",
    role: "tester",
  };

  it("accepte INVITED", () => {
    expect(validateInviteRedemption(base, { email: "test@example.com" })).toMatchObject({
      ok: true,
      code: "OK",
      status: "INVITED",
      role: "tester",
    });
  });

  it("refuse ACTIVE", () => {
    expect(validateInviteRedemption({ ...base, status: "ACTIVE", redeemed_by: "u" }, { email: "test@example.com" })).toEqual({
      ok: false,
      code: "ALREADY_USED",
    });
  });

  it("refuse DISABLED (et revoked_at historique)", () => {
    expect(validateInviteRedemption({ ...base, status: "DISABLED" }, { email: "test@example.com" })).toEqual({
      ok: false,
      code: "DISABLED",
    });
    expect(
      validateInviteRedemption({ ...base, revoked_at: "2026-01-01T00:00:00.000Z" }, { email: "test@example.com" })
    ).toEqual({ ok: false, code: "DISABLED" });
  });
});

describe("roster local ADMIN + TESTER_01..10 sans PII", () => {
  it("produit 11 comptes placeholder .invalid", () => {
    const roster = buildLocalBetaRoster();
    expect(roster).toHaveLength(11);
    expect(roster[0]).toMatchObject({ id: "ADMIN", role: "admin", email: "admin@jovatax.beta.invalid" });
    expect(roster[1].id).toBe("TESTER_01");
    expect(roster[10].id).toBe("TESTER_10");
    expect(roster.every((r) => r.email.endsWith("@jovatax.beta.invalid"))).toBe(true);
    expect(roster.every((r) => !/\.(com|be|fr)$/i.test(r.email))).toBe(true);
  });
});
