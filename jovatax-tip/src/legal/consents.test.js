import { describe, expect, it } from "vitest";
import {
  BETA_NDA_VERSION,
  CGU_STATUS,
  CGU_VERSION,
  PRIVACY_DOC_VERSION,
  PRIVACY_CONTACT_PLACEHOLDER,
} from "./consents.js";

describe("legal consents", () => {
  it("sépare versions CGU, Privacy et NDA", () => {
    expect(CGU_VERSION).toBe("0.1");
    expect(CGU_STATUS).toMatch(/À VALIDER JURIDIQUEMENT/);
    expect(PRIVACY_DOC_VERSION).toMatch(/^stub-/);
    expect(BETA_NDA_VERSION).toMatch(/^beta-nda-stub-/);
    expect(CGU_VERSION).not.toBe(PRIVACY_DOC_VERSION);
    expect(BETA_NDA_VERSION).not.toBe(CGU_VERSION);
  });

  it("n'invente pas de contact vie privée définitif", () => {
    expect(PRIVACY_CONTACT_PLACEHOLDER).toMatch(/À VALIDER JURIDIQUEMENT/);
  });
});
