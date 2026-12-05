import { describe, expect, it } from "vitest";
import { getAuthClientOptions } from "./authStorage.js";

describe("authStorage continuity", () => {
  it("web options: persistSession + autoRefreshToken + pkce", async () => {
    const opts = await getAuthClientOptions();
    expect(opts.auth.persistSession).toBe(true);
    expect(opts.auth.autoRefreshToken).toBe(true);
    expect(opts.auth.flowType).toBe("pkce");
    expect(opts.auth.detectSessionInUrl).toBe(true);
  });
});
