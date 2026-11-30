import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BETA_NDA_VERSION, CGU_VERSION, PRIVACY_DOC_VERSION, legalAcceptanceGaps } from "./consents.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("audit acceptations légales (technique)", () => {
  it("expose 3 versions distinctes CGU / Privacy / NDA", () => {
    expect(CGU_VERSION).toBe("0.1");
    expect(PRIVACY_DOC_VERSION).toBe("stub-0.1");
    expect(BETA_NDA_VERSION).toBe("beta-nda-stub-0.1");
    expect(new Set([CGU_VERSION, PRIVACY_DOC_VERSION, BETA_NDA_VERSION]).size).toBe(3);
  });

  it("sert les 3 documents légaux sous public/legal/", () => {
    for (const f of [
      "conditions-generales-jovatax.md",
      "privacy-policy-jovatax.md",
      "accord-confidentialite-beta-jovatax.md",
    ]) {
      const p = path.join(root, "public/legal", f);
      expect(existsSync(p)).toBe(true);
      expect(readFileSync(p, "utf8").length).toBeGreaterThan(200);
    }
  });

  it("migrations : RLS propriétaire sur consentements", () => {
    const legal = readFileSync(path.join(root, "supabase/migrations/20261001140000_jovatax_legal_consents.sql"), "utf8");
    const beta = readFileSync(path.join(root, "supabase/migrations/20261001150000_jovatax_beta_consents.sql"), "utf8");
    expect(legal).toMatch(/enable row level security/);
    expect(legal).toMatch(/auth\.uid\(\) = user_id/);
    expect(legal).toMatch(/primary key \(user_id, doc_type, version\)/);
    expect(beta).toMatch(/enable row level security/);
    expect(beta).toMatch(/auth\.uid\(\) = user_id/);
  });

  it("migration bêta : invitations, conformité serveur, RLS métier", () => {
    const m = readFileSync(
      path.join(root, "supabase/migrations/20261001160000_beta_invites_legal_compliance.sql"),
      "utf8"
    );
    expect(m).toMatch(/jovatax_beta_invitations/);
    expect(m).toMatch(/jovatax_beta_members/);
    expect(m).toMatch(/jovatax_legal_compliant/);
    expect(m).toMatch(/jovatax_compliance_status/);
    expect(m).toMatch(/jovatax_legal_compliant\(auth\.uid\(\)\)/);
  });

  it("versions SQL alignées avec legalVersions.js", () => {
    const m = readFileSync(
      path.join(root, "supabase/migrations/20261001160000_beta_invites_legal_compliance.sql"),
      "utf8"
    );
    const v = readFileSync(path.join(root, "src/legal/legalVersions.js"), "utf8");
    expect(m).toContain(`('cgu', '${CGU_VERSION}')`);
    expect(m).toContain(`('privacy', '${PRIVACY_DOC_VERSION}')`);
    expect(m).toContain(`('beta_nda', '${BETA_NDA_VERSION}')`);
    expect(v).toContain(`CGU_VERSION = "${CGU_VERSION}"`);
    expect(v).toContain(`PRIVACY_DOC_VERSION = "${PRIVACY_DOC_VERSION}"`);
    expect(v).toContain(`BETA_NDA_VERSION = "${BETA_NDA_VERSION}"`);
  });

  it("nouvelle version publiée CGU déclenche un gap (ré-acceptation)", () => {
    const future = legalAcceptanceGaps([
      { doc_type: "cgu", version: CGU_VERSION },
      { doc_type: "privacy", version: PRIVACY_DOC_VERSION },
    ]);
    expect(future.needsCgu).toBe(false);
    const bumped = legalAcceptanceGaps([
      { doc_type: "cgu", version: "0.0" },
      { doc_type: "privacy", version: PRIVACY_DOC_VERSION },
    ]);
    expect(bumped.needsCgu).toBe(true);
  });

  it("recordSignupConsents délègue CGU et Privacy (source)", () => {
    const src = readFileSync(path.join(root, "src/legal/consents.js"), "utf8");
    expect(src).toMatch(/recordSignupConsents[\s\S]*recordCguConsent/);
    expect(src).toMatch(/recordSignupConsents[\s\S]*recordPrivacyConsent/);
    expect(src).toMatch(/Promise\.all/);
  });
});

describe("recordCguConsent / recordPrivacyConsent payloads", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("upsert inclut doc_type et version courante", async () => {
    const rows = [];
    vi.doMock("../lib/supabase.js", () => ({
      getSupabase: () => ({
        from: (table) => ({
          upsert: (row) => {
            rows.push({ table, row });
            return Promise.resolve({ error: null });
          },
        }),
      }),
    }));
    const mod = await import("./consents.js");
    await mod.recordCguConsent("u1");
    await mod.recordPrivacyConsent("u1");
    await mod.recordBetaNdaConsent("u1");
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: "jovatax_legal_consents", row: expect.objectContaining({ doc_type: "cgu", version: CGU_VERSION }) }),
        expect.objectContaining({ table: "jovatax_legal_consents", row: expect.objectContaining({ doc_type: "privacy", version: PRIVACY_DOC_VERSION }) }),
        expect.objectContaining({
          table: "jovatax_beta_consents",
          row: expect.objectContaining({ consent_type: "private_beta_nda", version: BETA_NDA_VERSION }),
        }),
      ])
    );
  });
});

describe("câblage app (statique)", () => {
  it("Connexion appelle les 3 enregistrements à l'inscription", () => {
    const src = readFileSync(path.join(root, "src/jovatax-app.jsx"), "utf8");
    expect(src).toMatch(/recordSignupConsents/);
    expect(src).toMatch(/recordBetaNdaConsent/);
    expect(src).toMatch(/LegalReacceptGate/);
    expect(src).toMatch(/BetaInviteGate/);
    expect(src).toMatch(/redeemBetaInvitation/);
    expect(src).toMatch(/conditions-generales-jovatax\.md/);
    expect(src).toMatch(/privacy-policy-jovatax\.md/);
    expect(src).toMatch(/accord-confidentialite-beta-jovatax\.md/);
  });

  it("LegalReacceptGate couvre le NDA", () => {
    const gate = readFileSync(path.join(root, "src/legal/LegalReacceptGate.jsx"), "utf8");
    expect(gate).toMatch(/needsNda/);
    expect(gate).toMatch(/fetchAllLegalAcceptanceGaps/);
    expect(gate).toMatch(/recordBetaNdaConsent/);
  });

  it("Edge redeem-beta-invitation vérifie e-mail et état invitation", () => {
    const edge = readFileSync(path.join(root, "supabase/functions/redeem-beta-invitation/index.ts"), "utf8");
    expect(edge).toMatch(/jovatax_beta_invitations/);
    expect(edge).toMatch(/EMAIL_MISMATCH/);
    expect(edge).toMatch(/DISABLED/);
    expect(edge).toMatch(/ALREADY_USED/);
    expect(edge).toMatch(/EXPIRED/);
    expect(edge).toMatch(/status.*ACTIVE/);
    expect(edge).toMatch(/role/);
  });
});
