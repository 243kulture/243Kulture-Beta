/**
 * Validation Try Live — captures UX states at http://127.0.0.1:4317
 */
import { chromium, devices } from "playwright";
import { mkdir } from "fs/promises";
import path from "path";

const BASE = "http://127.0.0.1:4317";
const OUT = "/cursor/stores/bc-ba112ba9-8a5a-493d-b0b2-d7fbb009e8cc/media/validation";

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, name), fullPage: true });
}

async function loginIndependant(page) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await shot(page, "01-login.png");
  await page.getByPlaceholder("Email").fill("test@jovatax.demo");
  await page.getByPlaceholder("Mot de passe").fill("secret12");
  await page.getByRole("button", { name: "Se connecter" }).last().click();
  await page.waitForTimeout(1200);
  await shot(page, "02-choix-profil.png");
  await page.getByRole("button", { name: /Je suis indépendant/ }).click();
  await page.waitForTimeout(400);
  await shot(page, "03-logement.png");
  await page.getByRole("button", { name: "Locataire" }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.waitForTimeout(400);
  await shot(page, "04-comptable.png");
  await page.getByRole("button", { name: /Je n'ai pas d'autre comptable/ }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.waitForTimeout(1000);
  await shot(page, "05-dashboard.png");
}

async function clickNav(page, label) {
  const sidebar = page.locator("aside nav button").filter({ hasText: label });
  if (await sidebar.count()) await sidebar.first().click();
  else await page.locator("nav button").filter({ hasText: label }).first().click();
  await page.waitForTimeout(600);
}

const observations = [];

function log(msg) {
  observations.push(msg);
  console.log(msg);
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  await loginIndependant(page);

  const bandeau = await page.getByText(/exemples, pas tes données/).count();
  log(`Bandeau données exemple: ${bandeau > 0 ? "visible" : "absent"}`);

  const confiance = await page.locator("text=/Calcul confirmé|Estimation|Info manquante|À faire vérifier/").allTextContents();
  log(`Statuts confiance accueil: ${confiance.slice(0, 3).join(" | ") || "aucun"}`);

  await clickNav(page, "Factures");
  await shot(page, "06-factures.png");

  await clickNav(page, "Dépenses");
  await shot(page, "07-depenses.png");
  await page.getByRole("button", { name: /Ajouter/ }).first().click().catch(() => {});
  await page.waitForTimeout(500);
  if (await page.getByText("Encodage manuel").count()) {
    await page.getByText("Encodage manuel").click();
    await page.waitForTimeout(400);
    await shot(page, "08-depense-manuel-sheet.png");
    await page.keyboard.press("Escape");
  }

  await clickNav(page, "Impôts");
  await shot(page, "09-impots-tva-ipp.png");

  await clickNav(page, "Assistant");
  await shot(page, "10-assistant.png");
  const input = page.getByPlaceholder(/Pose ta question/i);
  if (await input.count()) {
    await input.fill("Combien de TVA pour le T3 ?");
    await page.getByRole("button", { name: /Envoyer/i }).click();
    await page.waitForTimeout(1500);
    await shot(page, "11-assistant-reponse.png");
  }

  await clickNav(page, "Banque");
  await shot(page, "12-banque-mock.png");

  await clickNav(page, "Comptable");
  await shot(page, "13-espace-comptable.png");

  await page.getByRole("button", { name: /Passer en Premium|Premium/i }).first().click().catch(() => {});
  await page.waitForTimeout(600);
  await shot(page, "14-premium-sheet.png");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /Effacer les exemples/i }).click().catch(() => {});
  await page.waitForTimeout(500);
  await shot(page, "15-vide-apres-effacer.png");

  const mobile = await browser.newContext({ ...devices["iPhone 12"] });
  const mp = await mobile.newPage();
  await mp.goto(BASE);
  await mp.getByPlaceholder("Email").fill("mob@demo.be");
  await mp.getByPlaceholder("Mot de passe").fill("secret12");
  await mp.getByRole("button", { name: "Se connecter" }).last().click();
  await mp.waitForTimeout(1200);
  await mp.getByRole("button", { name: /Je suis indépendant/ }).click();
  await mp.waitForTimeout(300);
  await mp.getByRole("button", { name: "Locataire" }).click();
  await mp.waitForTimeout(200);
  await mp.getByRole("button", { name: "Continuer" }).click();
  await mp.waitForTimeout(300);
  await mp.getByRole("button", { name: /Je n'ai pas d'autre comptable/ }).click();
  await mp.getByRole("button", { name: "Continuer" }).click();
  await mp.waitForTimeout(1000);
  await shot(mp, "16-mobile-accueil.png");
  await clickNav(mp, "Assistant");
  await shot(mp, "17-mobile-assistant.png");

  const title = await page.title();
  const netto = await page.locator("text=/netto/i").count();
  log(`Title: ${title}, occurrences 'netto' (desktop): ${netto}`);

  await browser.close();
  console.log("\n--- OBS ---\n" + observations.join("\n"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
