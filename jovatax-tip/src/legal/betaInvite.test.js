import { describe, expect, it } from "vitest";
import { validateInviteRedemption, hashInviteToken } from "./betaInvite.js";

const baseInvite = {
  email: "test@example.com",
  expires_at: "2099-01-01T00:00:00.000Z",
  revoked_at: null,
  redeemed_by: null,
  status: "INVITED",
  role: "tester",
};

describe("validateInviteRedemption", () => {
  it("accepte une invitation valide pour le bon e-mail", () => {
    expect(validateInviteRedemption(baseInvite, { email: "test@example.com" })).toMatchObject({
      ok: true,
      code: "OK",
    });
  });

  it("refuse si invitation absente", () => {
    expect(validateInviteRedemption(null, { email: "a@b.c" })).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("refuse si désactivée (DISABLED)", () => {
    expect(
      validateInviteRedemption({ ...baseInvite, revoked_at: "2026-01-01T00:00:00.000Z" }, { email: "test@example.com" })
    ).toEqual({ ok: false, code: "DISABLED" });
  });

  it("refuse si déjà utilisée", () => {
    expect(
      validateInviteRedemption({ ...baseInvite, redeemed_by: "uuid", status: "ACTIVE" }, { email: "test@example.com" })
    ).toEqual({ ok: false, code: "ALREADY_USED" });
  });

  it("refuse si expirée", () => {
    expect(
      validateInviteRedemption(
        { ...baseInvite, expires_at: "2020-01-01T00:00:00.000Z" },
        { email: "test@example.com", now: new Date("2026-01-01") }
      )
    ).toEqual({ ok: false, code: "EXPIRED" });
  });

  it("refuse si e-mail différent", () => {
    expect(validateInviteRedemption(baseInvite, { email: "other@example.com" })).toEqual({
      ok: false,
      code: "EMAIL_MISMATCH",
    });
  });
});

describe("hashInviteToken", () => {
  it("produit un hash SHA-256 hex stable", async () => {
    const a = await hashInviteToken("secret-code");
    const b = await hashInviteToken("secret-code");
    expect(a).toBe(b);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
  });
});
