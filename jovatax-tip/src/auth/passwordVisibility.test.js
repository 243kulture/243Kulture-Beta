import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const appSrc = readFileSync(path.join(root, "src/jovatax-app.jsx"), "utf8");

describe("visibilité mot de passe (login UI)", () => {
  it("expose PasswordField avec bascule œil et aria-label FR", () => {
    expect(appSrc).toMatch(/function PasswordField\(/);
    expect(appSrc).toMatch(/Afficher le mot de passe/);
    expect(appSrc).toMatch(/Masquer le mot de passe/);
    expect(appSrc).toMatch(/aria-pressed=\{visible\}/);
    expect(appSrc).toMatch(/type=\{visible \? "text" : "password"\}/);
    expect(appSrc).toMatch(/\bEye\b/);
    expect(appSrc).toMatch(/\bEyeOff\b/);
    expect(appSrc).toMatch(/\bname\b/);
  });

  it("câble PasswordField sur connexion, inscription et nouveau MDP", () => {
    expect(appSrc).toMatch(/id="jovatax-auth-password"/);
    expect(appSrc).toMatch(/id="jovatax-auth-password-new"/);
    expect(appSrc).toMatch(/id="jovatax-auth-password-confirm"/);
    const passwordFieldUsages = (appSrc.match(/<PasswordField\b/g) || []).length;
    expect(passwordFieldUsages).toBeGreaterThanOrEqual(3);
  });
});
