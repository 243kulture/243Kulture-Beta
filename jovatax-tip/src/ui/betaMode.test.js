import { describe, expect, it } from "vitest";
import { BETA_PRODUCT_LABEL, BETA_VERSION_HINT } from "./BetaModeBar.jsx";
import {
  FEEDBACK_KINDS,
  FEEDBACK_USER_MESSAGES,
  classifyFeedbackServerReason,
  feedbackFailureMessage,
  persistFeedbackServer,
  validateAndBuildFeedback,
  resolveFeedbackUserId,
} from "./TesterFeedbackSheet.jsx";
import { A_VENIR_LABEL } from "./FiscalSituationBanner.jsx";
import { PEPPOL_BETA_STATUS, peppolInvoiceBadgeLabel } from "../peppol/statusLabels.js";

describe("Beta mode UI", () => {
  it("expose les libellés Jovatax Beta", () => {
    expect(BETA_PRODUCT_LABEL).toBe("Jovatax Beta");
    expect(BETA_VERSION_HINT).toMatch(/Version de test/);
    expect(BETA_VERSION_HINT).toMatch(/expérimentales/);
  });

  it("couvre les 5 types de feedback PRIVATE BETA", () => {
    expect(FEEDBACK_KINDS.map((k) => k.id)).toEqual([
      "bug",
      "suggestion",
      "comprehension",
      "missing_feature",
      "other",
    ]);
  });

  it("valide un feedback minimal", () => {
    const ok = validateAndBuildFeedback({ kind: "suggestion", message: "Ajouter un export PDF" });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.entry.kind).toBe("suggestion");
      expect(ok.entry.version).toBe("0.1");
    }
  });

  it("refuse un feedback vide ou type inconnu", () => {
    expect(validateAndBuildFeedback({ kind: "bug", message: "ab" }).ok).toBe(false);
    expect(validateAndBuildFeedback({ kind: "hack", message: "assez long" }).ok).toBe(false);
  });

  it("messages feedback : offline ≠ connecte-toi ; session / gate / serveur honnêtes", () => {
    expect(feedbackFailureMessage("OFFLINE")).toBe(FEEDBACK_USER_MESSAGES.OFFLINE);
    expect(feedbackFailureMessage("NO_SUPABASE")).toBe(FEEDBACK_USER_MESSAGES.OFFLINE);
    expect(feedbackFailureMessage("NO_USER", { persistence: false })).toBe(FEEDBACK_USER_MESSAGES.OFFLINE);
    expect(feedbackFailureMessage("SESSION_EXPIRED")).toBe(FEEDBACK_USER_MESSAGES.SESSION_EXPIRED);
    expect(feedbackFailureMessage("GATE_DENIED")).toBe(FEEDBACK_USER_MESSAGES.GATE_DENIED);
    expect(feedbackFailureMessage("new row violates row-level security policy")).toBe(
      FEEDBACK_USER_MESSAGES.GATE_DENIED
    );
    expect(feedbackFailureMessage("Failed to fetch")).toBe(FEEDBACK_USER_MESSAGES.OFFLINE);
    expect(feedbackFailureMessage("weird boom")).toBe(FEEDBACK_USER_MESSAGES.SERVER_ERROR);
    expect(feedbackFailureMessage("OFFLINE").toLowerCase()).not.toContain("connecte-toi");
    expect(feedbackFailureMessage("SESSION_EXPIRED").toLowerCase()).toMatch(/reconnecte/);
  });

  it("classifyFeedbackServerReason mappe RLS / réseau / JWT", () => {
    expect(classifyFeedbackServerReason("new row violates row-level security policy")).toBe("GATE_DENIED");
    expect(classifyFeedbackServerReason("Failed to fetch")).toBe("OFFLINE");
    expect(classifyFeedbackServerReason("JWT expired")).toBe("SESSION_EXPIRED");
    expect(classifyFeedbackServerReason("SESSION_EXPIRED")).toBe("SESSION_EXPIRED");
  });

  it("resolveFeedbackUserId : session live + JWT requis (prop seule refusée)", async () => {
    const withJwt = {
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: "uid-from-session" }, access_token: "tok" } },
        }),
      },
    };
    const a = await resolveFeedbackUserId("prop-uid", withJwt);
    expect(a).toEqual({ userId: "uid-from-session", fromSession: true });

    const propOnlyNoSession = {
      auth: {
        getSession: async () => ({ data: { session: null } }),
        refreshSession: async () => ({ data: { session: null } }),
      },
    };
    const b = await resolveFeedbackUserId("stale-prop-uid", propOnlyNoSession);
    expect(b.userId).toBeNull();

    const sessionSansToken = {
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: "uid" }, access_token: null } },
        }),
        refreshSession: async () => ({
          data: { session: { user: { id: "uid-refreshed" }, access_token: "tok2" } },
        }),
      },
    };
    const c = await resolveFeedbackUserId(null, sessionSansToken);
    expect(c).toEqual({ userId: "uid-refreshed", fromSession: true });
  });

  it("persistFeedbackServer : persistence false → OFFLINE sans appel réseau", async () => {
    const offline = await persistFeedbackServer(
      { kind: "bug", message: "hors ligne test", version: "0.1" },
      { persistence: false }
    );
    expect(offline).toEqual({ ok: false, reason: "OFFLINE" });
  });

  it("affiche A_VENIR comme disponible prochainement", () => {
    expect(A_VENIR_LABEL).toBe("disponible prochainement");
  });
});

describe("Peppol beta honesty labels", () => {
  it("constants internes restent honnêtes ; badge testeur hide-grey", () => {
    expect(PEPPOL_BETA_STATUS).toBe("EXPERIMENTAL / SANDBOX BLOCKED");
    // Default VITE_SHOW_LEGAL_DEV_STATUS off → no EXPERIMENTAL jargon for testers
    expect(peppolInvoiceBadgeLabel({ peppol: true })).toMatch(/indisponible/i);
    expect(peppolInvoiceBadgeLabel({ peppol: true })).not.toMatch(/EXPERIMENTAL/i);
    expect(peppolInvoiceBadgeLabel({ peppolStatus: "emission_blocked" })).not.toMatch(/envoy/i);
  });

  it("n'invente pas un succès sans apMessageId", () => {
    const label = peppolInvoiceBadgeLabel({ peppolStatus: "sent" });
    expect(label.toLowerCase()).not.toContain("envoyée");
    expect(label).toMatch(/Peppol/);
  });
});
