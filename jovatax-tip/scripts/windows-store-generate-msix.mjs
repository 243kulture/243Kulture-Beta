#!/usr/bin/env node
/**
 * Génère un ZIP MSIX via le service public PWABuilder (Hosted App / Edge).
 * Refuse d'appeler l'API si URL HTTPS ou IDs Partner Center manquent / placeholders.
 *
 * Prérequis humains:
 * 1. dist/ déployé en HTTPS (JOVATAX_PWA_URL)
 * 2. App créée dans Partner Center → Product Identity → Package ID + Publisher
 * 3. config/windows-store.env rempli (voir windows-store.env.example)
 *
 * Usage:
 *   node scripts/windows-store-generate-msix.mjs
 *   # ou: npm run windows:msix
 *
 * Ne publie JAMAIS en Production. Ne stocke aucun secret Partner Center dans git.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";

const API = "https://pwabuilder-windows-docker.azurewebsites.net/msix/generateZip";
const PLACEHOLDER_RE = /REPLACE_|your-domain|YOUR_|<.*>|example\.com/i;

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] == null || process.env[key] === "") process.env[key] = val;
  }
}

loadEnvFile(resolve("config/windows-store.env"));

const url = (process.env.JOVATAX_PWA_URL || "").replace(/\/$/, "");
const packageId = process.env.JOVATAX_MS_PACKAGE_ID || "";
const publisherCn = process.env.JOVATAX_MS_PUBLISHER_CN || "";
const publisherDisplay = process.env.JOVATAX_MS_PUBLISHER_DISPLAY_NAME || "";
const version = process.env.JOVATAX_MS_VERSION || "0.1.0.0";
const outDir = resolve(process.env.JOVATAX_MS_OUT_DIR || "windows-store-out");

const missing = [];
if (!url || !/^https:\/\//i.test(url) || PLACEHOLDER_RE.test(url)) {
  missing.push("JOVATAX_PWA_URL (HTTPS réel, pas de placeholder)");
}
if (!packageId || PLACEHOLDER_RE.test(packageId)) {
  missing.push("JOVATAX_MS_PACKAGE_ID (Partner Center Product Identity)");
}
if (!publisherCn || PLACEHOLDER_RE.test(publisherCn)) {
  missing.push("JOVATAX_MS_PUBLISHER_CN (Partner Center Publisher CN=…)");
}
if (!publisherDisplay || PLACEHOLDER_RE.test(publisherDisplay)) {
  missing.push("JOVATAX_MS_PUBLISHER_DISPLAY_NAME");
}

if (missing.length) {
  console.error("BLOCKED: génération MSIX impossible sans valeurs réelles.");
  for (const m of missing) console.error(`  - ${m}`);
  console.error("");
  console.error("Actions humaines:");
  console.error("  1. Déployer dist/ en HTTPS → renseigner JOVATAX_PWA_URL");
  console.error("  2. Partner Center (login Jordy.lassman@outlook.com) → app → Product Identity → IDs");
  console.error("  3. Copier config/windows-store.env.example → config/windows-store.env");
  console.error("  4. Relancer: npm run windows:msix");
  console.error("");
  console.error("Ne jamais inventer Publisher ID / Package ID. Ne pas publier Production.");
  process.exit(2);
}

if (!/^\d+\.\d+\.\d+\.\d+$/.test(version)) {
  console.error(`FAIL: JOVATAX_MS_VERSION doit avoir 4 segments (reçu: ${version})`);
  process.exit(1);
}

const body = {
  name: "Jovatax",
  packageId,
  applicationId: "Jovatax",
  url,
  version,
  allowSigning: true,
  publisher: {
    displayName: publisherDisplay,
    commonName: publisherCn,
  },
  generateModernPackage: true,
  classicPackage: {
    generate: true,
    version,
  },
  edgeHtmlPackage: { generate: false },
  edgeChannel: "stable",
  resourceLanguage: "FR-BE",
  usePwaBuilderWithCustomManifest: false,
  images: {
    baseImage: `${url}/icons/icon-512.png`,
    backgroundColor: "transparent",
    padding: 0.2,
  },
};

console.log("Appel PWABuilder generateZip…");
console.log(`  url=${url}`);
console.log(`  packageId=${packageId}`);
console.log(`  version=${version}`);
console.log(`  publisher.displayName=${publisherDisplay}`);
console.log("  publisher.commonName=(renseigné, non loggé en entier pour bruit)");

const res = await fetch(API, {
  method: "POST",
  headers: { "Content-Type": "application/json", Accept: "application/zip" },
  body: JSON.stringify(body),
});

if (!res.ok) {
  const text = await res.text().catch(() => "");
  console.error(`FAIL: PWABuilder HTTP ${res.status}`);
  console.error(text.slice(0, 2000));
  process.exit(1);
}

const buf = Buffer.from(await res.arrayBuffer());
if (buf.length < 1024) {
  console.error("FAIL: réponse trop petite — probablement une erreur JSON, pas un ZIP");
  console.error(buf.toString("utf8").slice(0, 1000));
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, `Jovatax_${version.replace(/\./g, "_")}_pwabuilder.zip`);
writeFileSync(outPath, buf);
console.log(`OK: ${outPath} (${buf.length} bytes)`);
console.log("Ensuite (humain): Partner Center → Packages → upload → piste Internal Testing.");
console.log("NE PAS publier Production.");
process.exit(0);
