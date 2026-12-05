import { describe, expect, it } from "vitest";
import {
  canUseAccountantExchange,
  normalizeScopes,
  normalizePermissions,
  hasAnyScope,
  canDownload,
  canComment,
  canModifyLedger,
  DEFAULT_SCOPES,
} from "./grants.js";

describe("comptable grants — plan + scopes", () => {
  it("réserver exchange à Pro+", () => {
    expect(canUseAccountantExchange("essentiel")).toBe(false);
    expect(canUseAccountantExchange("standard")).toBe(false);
    expect(canUseAccountantExchange("standard_plus")).toBe(false);
    expect(canUseAccountantExchange("premium")).toBe(false); // alias → standard_plus
    expect(canUseAccountantExchange("pro_plus")).toBe(true);
  });

  it("scopes vides = pas de partage (Pro+ ≠ auto-share)", () => {
    expect(hasAnyScope(DEFAULT_SCOPES)).toBe(false);
    expect(hasAnyScope({})).toBe(false);
    expect(hasAnyScope({ invoices: true })).toBe(true);
  });

  it("normalizePermissions : view défaut true, modify jamais implicite", () => {
    expect(normalizePermissions(undefined)).toEqual({
      view: true,
      download: false,
      comment: false,
      modify: false,
    });
    expect(normalizePermissions({ download: true, comment: true }).download).toBe(true);
  });

  it("canModifyLedger toujours false (RLS ledger write refusée)", () => {
    expect(canModifyLedger({ status: "active", permissions: { modify: true } })).toBe(false);
  });

  it("download / comment selon permissions actives", () => {
    expect(canDownload({ status: "active", permissions: { download: true } })).toBe(true);
    expect(canDownload({ status: "revoked", permissions: { download: true } })).toBe(false);
    expect(canComment({ status: "active", permissions: { comment: true } })).toBe(true);
    expect(canComment({ status: "pending", permissions: { comment: true } })).toBe(false);
  });

  it("normalizeScopes coerce booleans", () => {
    expect(normalizeScopes({ invoices: 1, expenses: "yes" })).toEqual({
      invoices: true,
      expenses: true,
      documents: false,
      reports: false,
    });
  });
});
