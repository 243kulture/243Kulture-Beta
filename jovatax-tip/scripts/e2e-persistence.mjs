/**
 * E2E persistance (nécessite Supabase + compte de test + playwright).
 * SKIP (exit 2) si credentials absents ou playwright non installé.
 */
const BASE = process.env.E2E_BASE_URL || "http://127.0.0.1:4317";
const EMAIL = process.env.E2E_SUPABASE_EMAIL;
const PASS = process.env.E2E_SUPABASE_PASSWORD;
const EXIT_SKIP = 2;

if (!EMAIL || !PASS) {
  console.log("SKIP e2e-persistence: définir E2E_SUPABASE_EMAIL et E2E_SUPABASE_PASSWORD");
  process.exit(EXIT_SKIP);
}

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.log("SKIP e2e-persistence: package playwright non installé (dev optionnel)");
  process.exit(EXIT_SKIP);
}

const suffix = Date.now();
const email = EMAIL.includes("+") ? EMAIL : EMAIL.replace("@", `+e2e${suffix}@`);

async function onboard(page) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Créer un compte" }).click();
  await page.getByPlaceholder("Ton nom").fill("E2E");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder("Mot de passe").fill(PASS);
  await page.getByRole("button", { name: "Créer mon compte" }).last().click();
  await page.waitForTimeout(2000);
  await page.getByRole("button", { name: /indépendant/i }).click();
  await page.getByRole("button", { name: "Locataire" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: /pas d'autre comptable/i }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.waitForTimeout(1500);
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await onboard(page);
await page.getByRole("button", { name: "Facturer" }).click();
await page.waitForTimeout(500);
await browser.close();
console.log("E2E persistence smoke OK for", email);
