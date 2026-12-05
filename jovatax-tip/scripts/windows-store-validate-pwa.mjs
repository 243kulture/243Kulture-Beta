#!/usr/bin/env node
/**
 * Valide les artefacts PWA Jovatax pour packaging Microsoft Store (PWABuilder → MSIX).
 * Ne génère pas de package ; ne invente aucun Publisher ID.
 *
 * Usage: node scripts/windows-store-validate-pwa.mjs [--dist=dist]
 */
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const distArg = process.argv.find((a) => a.startsWith("--dist="));
const dist = resolve(distArg ? distArg.slice("--dist=".length) : "dist");

const requiredFiles = [
  "index.html",
  "manifest.webmanifest",
  "sw.js",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/jovatax-icon.svg",
];

const errors = [];
const warnings = [];
const ok = [];

function check(cond, msg, soft = false) {
  if (cond) ok.push(msg);
  else if (soft) warnings.push(msg);
  else errors.push(msg);
}

if (!existsSync(dist) || !statSync(dist).isDirectory()) {
  console.error(`FAIL: dossier dist introuvable: ${dist}`);
  console.error("Exécute d'abord: npm run build");
  process.exit(1);
}

for (const rel of requiredFiles) {
  const p = join(dist, rel);
  check(existsSync(p), `fichier ${rel}`);
}

let manifest;
try {
  manifest = JSON.parse(readFileSync(join(dist, "manifest.webmanifest"), "utf8"));
} catch (e) {
  errors.push(`manifest.webmanifest JSON invalide: ${e.message}`);
  manifest = null;
}

if (manifest) {
  check(manifest.name === "Jovatax", `name === "Jovatax" (reçu: ${manifest.name})`);
  check(manifest.short_name === "Jovatax", `short_name === "Jovatax"`);
  check(manifest.id === "be.jovatax.app", `id === "be.jovatax.app"`);
  check(typeof manifest.description === "string" && manifest.description.length > 10, "description présente");
  check(manifest.display === "standalone" || (manifest.display_override || []).includes("standalone"), "display standalone");
  check(!!manifest.theme_color, `theme_color ${manifest.theme_color || "?"}`);
  check(!!manifest.background_color, `background_color ${manifest.background_color || "?"}`);
  check(manifest.start_url != null, `start_url ${manifest.start_url}`);
  check(manifest.scope != null, `scope ${manifest.scope}`);
  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  check(icons.some((i) => String(i.sizes).includes("192")), "icone 192");
  check(icons.some((i) => String(i.sizes).includes("512")), "icone 512");
  check(
    icons.some((i) => String(i.purpose || "").includes("maskable")),
    "icone maskable",
    true
  );
}

const indexHtml = existsSync(join(dist, "index.html"))
  ? readFileSync(join(dist, "index.html"), "utf8")
  : "";
check(/manifest\.webmanifest/.test(indexHtml), "index.html lie le manifest");
check(/Jovatax/i.test(indexHtml), "index.html mentionne Jovatax");
check(!/Netto/i.test(indexHtml), "pas de branding Netto dans index.html");

const sw = existsSync(join(dist, "sw.js")) ? readFileSync(join(dist, "sw.js"), "utf8") : "";
check(/addEventListener\s*\(\s*["']install["']/.test(sw), "SW: install");
check(/addEventListener\s*\(\s*["']fetch["']/.test(sw), "SW: fetch");

const forbidden = [/service_role/i, /SUPABASE_SERVICE_ROLE/, /BEGIN (RSA |OPENSSH )?PRIVATE KEY/];
for (const rel of ["index.html", "manifest.webmanifest", "sw.js"]) {
  const p = join(dist, rel);
  if (!existsSync(p)) continue;
  const text = readFileSync(p, "utf8");
  for (const re of forbidden) {
    check(!re.test(text), `pas de secret dans ${rel} (${re})`);
  }
}

console.log("=== Jovatax Windows Store — validation PWA ===");
console.log(`dist: ${dist}`);
for (const m of ok) console.log(`PASS  ${m}`);
for (const m of warnings) console.log(`WARN  ${m}`);
for (const m of errors) console.log(`FAIL  ${m}`);
console.log("---");
console.log(`OK=${ok.length} WARN=${warnings.length} FAIL=${errors.length}`);
console.log(
  "Note: génération MSIX PWABuilder exige une URL HTTPS réelle + IDs Partner Center (script windows-store-generate-msix.mjs)."
);

if (errors.length) process.exit(1);
console.log("VERDICT: PWA artefacts READY pour packaging (HTTPS + Partner Center encore humains).");
process.exit(0);
