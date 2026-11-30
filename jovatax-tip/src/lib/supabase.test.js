import { describe, expect, it, vi } from "vitest";

describe("supabase config", () => {
  it("isSupabaseConfigured reflète les variables Vite", async () => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-key");
    const { isSupabaseConfigured } = await import("./supabase.js");
    expect(isSupabaseConfigured()).toBe(true);
    vi.unstubAllEnvs();
  });
});
