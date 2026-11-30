// @ts-check
/**
 * L0 A7 — runtime PCMN 100% JS catalog (pas de client jovatax_pcmn_accounts).
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveChart } from "../pcmn/resolveChart.js";

const tipRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "dist" || name === "android") continue;
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(js|jsx|mjs)$/.test(name) && !/\.test\./.test(name)) out.push(p);
  }
  return out;
}

describe("L0 A7 — PCMN JS only", () => {
  it("src/ runtime n'interroge pas jovatax_pcmn_accounts", () => {
    const hits = [];
    for (const f of walk(path.join(tipRoot, "src"))) {
      const text = readFileSync(f, "utf8");
      if (text.includes("jovatax_pcmn_accounts")) hits.push(path.relative(tipRoot, f));
    }
    expect(hits).toEqual([]);
  });

  it("resolveChart retourne un catalog JS utilisable", () => {
    const chart = resolveChart();
    expect(chart).toBeTruthy();
    expect(Array.isArray(chart.accounts)).toBe(true);
    expect(chart.accounts.length).toBeGreaterThan(0);
    expect(chart.versionId || chart.meta?.id).toBeTruthy();
  });
});
