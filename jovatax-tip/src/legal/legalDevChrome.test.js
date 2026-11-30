import { describe, expect, it, vi } from "vitest";
import {
  showLegalValidationChrome,
  showInternalAuthHints,
  testerFacingBlockedCopy,
  showRawConfidenceCodes,
  testerFacingLegalStatus,
  testerFacingAuthError,
} from "./legalDevChrome.js";

describe("legalDevChrome", () => {
  it("default OFF for testers", () => {
    vi.stubEnv("VITE_SHOW_LEGAL_DEV_STATUS", "");
    expect(showLegalValidationChrome()).toBe(false);
    expect(showInternalAuthHints()).toBe(false);
    expect(showRawConfidenceCodes()).toBe(false);
    expect(testerFacingBlockedCopy("BLOCKED / À VENIR", "Arrive bientôt")).toBe("Arrive bientôt");
    expect(testerFacingLegalStatus("À VALIDER JURIDIQUEMENT")).toBe("");
    expect(testerFacingAuthError("MISSING_CREDENTIALS")).toMatch(/indisponible/i);
    expect(testerFacingAuthError("Invalid login credentials")).toBe("Invalid login credentials");
    vi.unstubAllEnvs();
  });

  it("ON only with explicit flag", () => {
    vi.stubEnv("VITE_SHOW_LEGAL_DEV_STATUS", "true");
    expect(showLegalValidationChrome()).toBe(true);
    expect(testerFacingBlockedCopy("BLOCKED", "Arrive bientôt")).toBe("BLOCKED");
    expect(testerFacingLegalStatus("À VALIDER JURIDIQUEMENT")).toBe("À VALIDER JURIDIQUEMENT");
    expect(testerFacingAuthError("MISSING_CREDENTIALS")).toBe("MISSING_CREDENTIALS");
    vi.unstubAllEnvs();
  });
});
