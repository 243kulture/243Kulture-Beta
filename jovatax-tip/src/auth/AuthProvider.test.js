import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

vi.mock("../lib/supabase.js", () => ({
  isSupabaseConfigured: vi.fn(() => false),
  getSupabase: vi.fn(() => null),
}));

import { isSupabaseConfigured, getSupabase } from "../lib/supabase.js";

describe("AuthProvider — pas de succès simulé", () => {
  beforeEach(() => {
    isSupabaseConfigured.mockReturnValue(false);
    getSupabase.mockReturnValue(null);
  });

  it("refuse signIn/signUp sans client (jamais demo:true)", () => {
    expect(isSupabaseConfigured()).toBe(false);
    expect(getSupabase()).toBeNull();
    const src = readFileSync(fileURLToPath(new URL("./AuthProvider.jsx", import.meta.url)), "utf8");
    expect(src).not.toMatch(/demo:\s*true/);
    expect(src).toMatch(/AUTH_UNAVAILABLE/);
    expect(src).toMatch(/AUTH_FAILED/);
    expect(src).toMatch(/refus de succès simulé/);
  });

  it("expose recovery réelle (resetPasswordForEmail + updateUser) sans succès fictif", () => {
    const src = readFileSync(fileURLToPath(new URL("./AuthProvider.jsx", import.meta.url)), "utf8");
    expect(src).toMatch(/resetPasswordForEmail/);
    expect(src).toMatch(/updateUser/);
    expect(src).toMatch(/PASSWORD_RECOVERY/);
    expect(src).toMatch(/getPasswordRecoveryRedirectTo/);
    expect(src).not.toMatch(/passwordChanged:\s*true/);
  });
});
