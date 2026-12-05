// @ts-check
import { describe, expect, it } from "vitest";
import {
  eur0Safe,
  eurSafe,
  fiscalResultLabel,
  fiscalResultState,
  formatMoney,
  moneyKind,
} from "./moneyDisplay.js";

describe("moneyDisplay — missing ≠ 0 €", () => {
  it("null / undefined / NaN → missing, jamais 0,00 €", () => {
    expect(moneyKind(null)).toBe("missing");
    expect(moneyKind(undefined)).toBe("missing");
    expect(moneyKind(Number.NaN)).toBe("missing");
    expect(formatMoney(null).text).toBe("Info manquante");
    expect(formatMoney(undefined).text).toBe("Info manquante");
    expect(eurSafe(null)).toBe("Info manquante");
    expect(eur0Safe(undefined)).toBe("Info manquante");
    expect(eurSafe(null)).not.toMatch(/0/);
  });

  it("0 réel → realZero avec 0,00 €", () => {
    expect(moneyKind(0)).toBe("realZero");
    expect(formatMoney(0).kind).toBe("realZero");
    expect(formatMoney(0).text).toMatch(/0/);
    expect(formatMoney(0).value).toBe(0);
  });

  it("montant positif → amount formaté fr-BE", () => {
    const r = formatMoney(1250.5);
    expect(r.kind).toBe("amount");
    expect(r.text).toContain("1");
    expect(r.value).toBe(1250.5);
  });

  it("fiscalResultState distingue missing / partial / realZero / calculated", () => {
    expect(fiscalResultState({ hasInputs: false, amount: null })).toBe("missing");
    expect(fiscalResultState({ hasInputs: true, amount: 0, confidenceStatus: "CONFIRMED" })).toBe("realZero");
    expect(fiscalResultState({ hasInputs: true, amount: 1200, confidenceStatus: "ESTIMATE" })).toBe("partial");
    expect(fiscalResultState({ hasInputs: true, amount: 1200, confidenceStatus: "CONFIRMED" })).toBe("calculated");
    expect(fiscalResultState({ hasInputs: true, amount: null, confidenceStatus: "ACCOUNTANT_REQUIRED" })).toBe(
      "impossible"
    );
    expect(fiscalResultLabel("missing")).toMatch(/manquantes/i);
    expect(fiscalResultLabel("realZero")).toMatch(/Zéro/i);
  });
});
