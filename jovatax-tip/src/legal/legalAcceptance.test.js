import { describe, expect, it } from "vitest";
import {
  BETA_NDA_VERSION,
  CGU_VERSION,
  betaNdaAcceptanceGap,
  fullLegalAcceptanceGaps,
  legalAcceptanceGaps,
  PRIVACY_DOC_VERSION,
} from "./consents.js";

describe("legalAcceptanceGaps", () => {
  it("exige CGU 0.1 et privacy stub séparément", () => {
    expect(legalAcceptanceGaps([])).toEqual({ needsCgu: true, needsPrivacy: true });
    expect(legalAcceptanceGaps([{ doc_type: "cgu", version: CGU_VERSION }])).toEqual({
      needsCgu: false,
      needsPrivacy: true,
    });
    expect(
      legalAcceptanceGaps([
        { doc_type: "cgu", version: CGU_VERSION },
        { doc_type: "privacy", version: PRIVACY_DOC_VERSION },
      ])
    ).toEqual({ needsCgu: false, needsPrivacy: false });
  });

  it("ré-exige CGU si seule une ancienne version stub était acceptée", () => {
    const gaps = legalAcceptanceGaps([
      { doc_type: "cgu", version: "stub-0.1" },
      { doc_type: "privacy", version: PRIVACY_DOC_VERSION },
    ]);
    expect(gaps.needsCgu).toBe(true);
    expect(gaps.needsPrivacy).toBe(false);
  });
});

describe("betaNdaAcceptanceGap / fullLegalAcceptanceGaps", () => {
  it("exige NDA courant non révoqué", () => {
    expect(betaNdaAcceptanceGap([])).toEqual({ needsNda: true });
    expect(
      betaNdaAcceptanceGap([{ consent_type: "private_beta_nda", version: BETA_NDA_VERSION, revoked_at: null }])
    ).toEqual({ needsNda: false });
    expect(
      betaNdaAcceptanceGap([{ consent_type: "private_beta_nda", version: BETA_NDA_VERSION, revoked_at: "2026-01-01" }])
    ).toEqual({ needsNda: true });
  });

  it("bump NDA déclenche needsNda dans le gate combiné", () => {
    const ok = fullLegalAcceptanceGaps(
      [{ doc_type: "cgu", version: CGU_VERSION }, { doc_type: "privacy", version: PRIVACY_DOC_VERSION }],
      [{ consent_type: "private_beta_nda", version: BETA_NDA_VERSION, revoked_at: null }]
    );
    expect(ok).toEqual({ needsCgu: false, needsPrivacy: false, needsNda: false });
    const bumped = fullLegalAcceptanceGaps(
      [{ doc_type: "cgu", version: CGU_VERSION }, { doc_type: "privacy", version: PRIVACY_DOC_VERSION }],
      [{ consent_type: "private_beta_nda", version: "old-nda", revoked_at: null }]
    );
    expect(bumped.needsNda).toBe(true);
  });
});
