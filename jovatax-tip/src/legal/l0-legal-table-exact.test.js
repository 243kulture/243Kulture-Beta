// @ts-check
/**
 * L0 A6 — table EXACTE legal_consents vs jovatax_legal_* (GO B unit / audit).
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const tipRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === "android") continue;
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(js|jsx|mjs|ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(p);
  }
  return out;
}

describe("L0 A6 — aucune référence from('legal_consents') sociale", () => {
  it("src/ n'appelle pas from('legal_consents') ni from('legal_required_versions')", () => {
    const files = walk(path.join(tipRoot, "src"));
    const bad = [];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      if (/from\(\s*["']legal_consents["']\s*\)/.test(text)) bad.push(path.relative(tipRoot, f));
      if (/from\(\s*["']legal_required_versions["']\s*\)/.test(text)) {
        bad.push(path.relative(tipRoot, f) + "#legal_required_versions");
      }
    }
    expect(bad).toEqual([]);
  });

  it("consents.js cible jovatax_legal_consents", () => {
    const consents = readFileSync(path.join(tipRoot, "src/legal/consents.js"), "utf8");
    expect(consents).toMatch(/from\(\s*["']jovatax_legal_consents["']\s*\)/);
    expect(consents).not.toMatch(/from\(\s*["']legal_consents["']\s*\)/);
  });

  it("workspace GDPR liste jovatax_legal_consents", () => {
    const ws = readFileSync(path.join(tipRoot, "src/data/workspace.js"), "utf8");
    expect(ws).toMatch(/jovatax_legal_consents/);
  });
});
