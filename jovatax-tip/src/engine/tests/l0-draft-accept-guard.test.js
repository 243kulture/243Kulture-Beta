// @ts-check
/**
 * L0 A5 — canAcceptDraft + scan garde UI jovatax-app.jsx L4740–4748 (GO B unit).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canAcceptDraft } from "../engines/gateMessages.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const appSrc = readFileSync(path.join(root, "src/jovatax-app.jsx"), "utf8");

const cleanDraft = {
  status: "DRAFT",
  postingId: null,
  ledgerPersisted: false,
  enclosedAutoPostActive: false,
  confirmRequired: true,
  gateResults: [],
  ok: true,
};

describe("L0 A5 — canAcceptDraft refus POSTED / non-DRAFT", () => {
  it("null → NO_DRAFT", () => {
    expect(canAcceptDraft(null)).toEqual({ ok: false, reason: "NO_DRAFT" });
  });

  it("status POSTED → NOT_DRAFT", () => {
    expect(canAcceptDraft({ ...cleanDraft, status: "POSTED" })).toEqual({
      ok: false,
      reason: "NOT_DRAFT",
    });
  });

  it("postingId set → HAS_POSTING_ID", () => {
    expect(canAcceptDraft({ ...cleanDraft, postingId: "p1" })).toEqual({
      ok: false,
      reason: "HAS_POSTING_ID",
    });
  });

  it("ledgerPersisted true → LEDGER_PERSISTED", () => {
    expect(canAcceptDraft({ ...cleanDraft, ledgerPersisted: true })).toEqual({
      ok: false,
      reason: "LEDGER_PERSISTED",
    });
  });

  it("enclosedAutoPostActive true → AUTO_POST_ON", () => {
    expect(canAcceptDraft({ ...cleanDraft, enclosedAutoPostActive: true })).toEqual({
      ok: false,
      reason: "AUTO_POST_ON",
    });
  });

  it("DRAFT clean → ok", () => {
    expect(canAcceptDraft(cleanDraft)).toEqual({ ok: true, reason: null });
  });
});

describe("L0 A5 — UI jovatax-app.jsx garde inline (miroir canAcceptDraft)", () => {
  it("bloc accept contient les 4 gardes anti-POSTED", () => {
    // Condition documentée checklist ~L4740–4748
    expect(appSrc).toMatch(/draft\.result\.status\s*!==\s*["']DRAFT["']/);
    expect(appSrc).toMatch(/draft\.result\.postingId\s*!=\s*null/);
    expect(appSrc).toMatch(/draft\.result\.ledgerPersisted\s*===\s*true/);
    expect(appSrc).toMatch(/draft\.result\.enclosedAutoPostActive\s*===\s*true/);
    expect(appSrc).toMatch(/n’est pas dans un état acceptable \(non posté\)/);
  });
});
