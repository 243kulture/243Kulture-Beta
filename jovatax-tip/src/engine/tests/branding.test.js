import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("../../../", import.meta.url).pathname;

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === "node_modules" || name === "dist" || name === ".git") continue;
    const st = statSync(p);
    if (st.isDirectory()) walk(p, acc);
    else if (/\.(js|jsx|html|json|css|md)$/.test(name)) acc.push(p);
  }
  return acc;
}

const PRODUCT_PATHS = [
  join(ROOT, "src"),
  join(ROOT, "index.html"),
  join(ROOT, "package.json"),
  join(ROOT, "README.md"),
];

describe("renommage Jovatax — marque dans le code produit", () => {
  it("aucune occurrence de l'ancienne marque (mot entier, insensible à la casse) hors ce fichier de test", () => {
    const legacy = /\bn[e]tto\b/i;
    const files = PRODUCT_PATHS.flatMap((p) => (p.endsWith("src") ? walk(p) : [p])).filter(
      (f) => !f.endsWith("branding.test.js")
    );
    const hits = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (legacy.test(text)) hits.push(relative(ROOT, file));
    }
    expect(hits).toEqual([]);
  });
});
