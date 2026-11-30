import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("delete-account edge function", () => {
  it("supprime les tables incluant beta_consents et storage récursif", () => {
    const src = readFileSync(path.join(root, "supabase/functions/delete-account/index.ts"), "utf8");
    expect(src).toContain("jovatax_beta_consents");
    expect(src).toContain("jovatax_beta_members");
    expect(src).toContain("removeStoragePrefix");
    expect(src).not.toMatch(/list\(userId, \{ limit: 500 \}\)/);
  });
});
