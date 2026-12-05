import { describe, expect, it } from "vitest";
import {
  normalizeBillingChoice,
  readBillingChoice,
  buildBillingChoice,
  reconcileChoiceWithActive,
  highlightPlanId,
  billingStatusCopy,
  canPersistPlanChoice,
} from "./planChoice.js";

describe("planChoice — chosen ≠ active", () => {
  it("normalise preferences.billing", () => {
    expect(readBillingChoice(null).chosenPlan).toBe("essentiel");
    expect(
      readBillingChoice({
        billing: { chosenPlan: "premium", choiceStatus: "checkout_pending" },
      }).chosenPlan
    ).toBe("standard_plus");
    expect(normalizeBillingChoice({ chosenPlan: "pro", choiceStatus: "weird" }).choiceStatus).toBe("none");
  });

  it("ne remplace pas un choix Premium par Essentiel sans échec explicite", () => {
    const choice = buildBillingChoice({
      chosenPlan: "standard_plus",
      choiceStatus: "checkout_pending",
    });
    const next = reconcileChoiceWithActive(choice, "essentiel", null);
    expect(next.chosenPlan).toBe("standard_plus");
    expect(next.choiceStatus).toBe("checkout_pending");
  });

  it("marque actif quand le serveur confirme le paiement", () => {
    const choice = buildBillingChoice({
      chosenPlan: "pro_plus",
      choiceStatus: "awaiting_webhook",
    });
    const next = reconcileChoiceWithActive(choice, "pro_plus", "active");
    expect(next.choiceStatus).toBe("active");
    expect(next.chosenPlan).toBe("pro_plus");
  });

  it("propage failed/canceled depuis subscription", () => {
    const choice = buildBillingChoice({ chosenPlan: "standard", choiceStatus: "checkout_pending" });
    expect(reconcileChoiceWithActive(choice, "essentiel", "failed").choiceStatus).toBe("failed");
    expect(reconcileChoiceWithActive(choice, "essentiel", "cancelled").choiceStatus).toBe("canceled");
  });

  it("highlight le choix, pas seulement l'actif", () => {
    expect(highlightPlanId({ activePlan: "essentiel", chosenPlan: "standard" })).toBe("standard");
    expect(highlightPlanId({ activePlan: "pro_plus", chosenPlan: "essentiel" })).toBe("pro_plus");
  });

  it("copy honnête : pas d'activation sans paiement", () => {
    const copy = billingStatusCopy({
      activePlan: "essentiel",
      choice: buildBillingChoice({ chosenPlan: "standard_plus", choiceStatus: "selected" }),
      persistence: true,
      mollieReady: true,
    });
    expect(copy.detail).toMatch(/pas encore activé/i);
    expect(copy.badgeLabel).toBe("Essentiel");
    expect(copy.nextStep).toMatch(/Mollie/);
  });

  it("copy Mollie manquant sans masquer le choix", () => {
    const copy = billingStatusCopy({
      activePlan: "essentiel",
      choice: buildBillingChoice({ chosenPlan: "pro_plus", choiceStatus: "selected" }),
      persistence: true,
      mollieReady: false,
    });
    expect(copy.detail).toMatch(/Choix enregistré/);
    expect(copy.detail).toMatch(/Pro\+/);
    expect(copy.nextStep).toMatch(/Mollie/);
  });

  it("aperçu local sans revendiquer un paiement", () => {
    const copy = billingStatusCopy({
      activePlan: "essentiel",
      choice: buildBillingChoice({ chosenPlan: "standard", choiceStatus: "selected" }),
      persistence: false,
      mollieReady: false,
    });
    expect(copy.detail).toMatch(/pas un abonnement payé/i);
  });

  it("autorise persister tout plan catalogue", () => {
    expect(canPersistPlanChoice("essentiel")).toBe(true);
    expect(canPersistPlanChoice("standard")).toBe(true);
    expect(canPersistPlanChoice("premium")).toBe(true);
    expect(canPersistPlanChoice("pro_plus")).toBe(true);
  });

  it("Pro test bêta (admin) ≠ Abonnement actif (mollie)", () => {
    const adminCopy = billingStatusCopy({
      activePlan: "pro_plus",
      choice: buildBillingChoice({ chosenPlan: "pro_plus", choiceStatus: "active" }),
      persistence: true,
      mollieReady: true,
      planSource: "admin",
    });
    expect(adminCopy.badgeLabel).toBe("Pro test bêta");
    expect(adminCopy.detail).toMatch(/aucun paiement/i);
    expect(adminCopy.testAccess).toBe(true);

    const mollieCopy = billingStatusCopy({
      activePlan: "pro_plus",
      choice: buildBillingChoice({ chosenPlan: "pro_plus", choiceStatus: "active" }),
      persistence: true,
      mollieReady: true,
      planSource: "mollie",
    });
    expect(mollieCopy.detail).toMatch(/Abonnement actif/i);
    expect(mollieCopy.testAccess).toBe(false);
  });

  it("reconcile admin n’invente pas lastPaymentStatus paid", () => {
    const next = reconcileChoiceWithActive(
      buildBillingChoice({ chosenPlan: "standard_plus", choiceStatus: "selected" }),
      "pro_plus",
      null,
      { planSource: "admin" }
    );
    expect(next.choiceStatus).toBe("active");
    expect(next.lastPaymentStatus).toBeNull();
    expect(next.testAccess).toBe(true);
  });
});
