// @ts-check
import { describe, expect, it } from "vitest";
import {
  JOVATAX_AUTH_CALLBACK,
  getPasswordRecoveryRedirectTo,
  requiredAuthRedirectAllowlist,
} from "./authRedirect.js";

describe("authRedirect", () => {
  it("utilise le deep link Capacitor hors navigateur (tests Node)", () => {
    expect(getPasswordRecoveryRedirectTo()).toBe(JOVATAX_AUTH_CALLBACK);
  });

  it("documente une allowlist fermée (pas de wildcard host arbitraire)", () => {
    const list = requiredAuthRedirectAllowlist();
    expect(list).toContain(JOVATAX_AUTH_CALLBACK);
    expect(list).toContain("jovatax://**");
    expect(list.every((u) => !u.includes("evil") && u !== "*")).toBe(true);
    expect(list.some((u) => u.startsWith("http://127.0.0.1:"))).toBe(true);
  });
});
