import { describe, expect, it } from "vitest";
import { fiscalProfileFromStorage } from "./workspace.js";
import { getValue } from "../engine/profile.js";

describe("fiscalProfileFromStorage", () => {
  it("retourne le profil stocké s'il existe", () => {
    const stored = { "vat.regime": { value: "normal", source: "user", confidence: "CONFIRMED", updatedAt: "2026-01-01" } };
    const p = fiscalProfileFromStorage(stored, "independant");
    expect(getValue(p, "vat.regime")).toBe("normal");
  });

  it("crée un profil vide sinon", () => {
    const p = fiscalProfileFromStorage(null, "independant");
    expect(p).toBeTruthy();
  });
});
