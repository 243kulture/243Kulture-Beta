import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const appSrc = readFileSync(path.join(root, "src/jovatax-app.jsx"), "utf8");
const mainActivity = readFileSync(
  path.join(root, "android/app/src/main/java/be/jovatax/app/MainActivity.java"),
  "utf8",
);
const manifest = readFileSync(path.join(root, "android/app/src/main/AndroidManifest.xml"), "utf8");

describe("sauvegarde MDP navigateur + Android Autofill", () => {
  it("utilise un <form> submit avec autocomplete username / current-password", () => {
    expect(appSrc).toMatch(/data-testid="jovatax-auth-form"/);
    expect(appSrc).toMatch(/autoComplete="username"/);
    expect(appSrc).toMatch(/name="username"/);
    expect(appSrc).toMatch(/name="password"/);
    expect(appSrc).toMatch(/autoComplete=\{mode === "connexion" \? "current-password" : "new-password"\}/);
    expect(appSrc).toMatch(/type="submit"/);
    expect(appSrc).toMatch(/e\.preventDefault\(\)/);
  });

  it("propose Se souvenir email + tip password manager (sans stocker le MDP)", () => {
    expect(appSrc).toMatch(/data-testid="jovatax-remember-email"/);
    expect(appSrc).toMatch(/data-testid="jovatax-password-save-tip"/);
    expect(appSrc).toMatch(/saveRememberedLogin/);
    expect(appSrc).toMatch(/passwordInputRef\.current\.type = "password"/);
  });

  it("active Autofill Framework sur MainActivity + Manifest", () => {
    expect(mainActivity).toMatch(/IMPORTANT_FOR_AUTOFILL_YES/);
    expect(mainActivity).toMatch(/setSaveFormData\(true\)/);
    expect(manifest).toMatch(/android:importantForAutofill="yes"/);
  });
});
