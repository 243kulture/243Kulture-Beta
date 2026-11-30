import { describe, expect, it } from "vitest";
import { isSecuredToolAllowed, runSecuredTool, SECURED_TOOL_NAMES } from "./securedTools.js";
import { respond, createChatState } from "./chatbot.js";
import { createLocalActionHistory } from "./actionHistory.js";
import { WRITE_TOOL_NAMES, clearToolJournal, getToolJournal } from "./toolContract.js";

describe("secured AI tools", () => {
  it("allowlist fermée — refuse SQL / secrets", () => {
    expect(isSecuredToolAllowed("get_dashboard_snapshot")).toBe(true);
    expect(isSecuredToolAllowed("run_sql")).toBe(false);
    expect(isSecuredToolAllowed("read_secrets")).toBe(false);
    const denied = runSecuredTool({ plan: "pro_plus" }, "run_sql", {});
    expect(denied.status).toBe("DENIED");
    expect(denied.deniedReason).toBe("TOOL_NOT_ALLOWLISTED");
    expect(SECURED_TOOL_NAMES.length).toBeGreaterThan(3);
  });

  it("detect_overdue via state app — pas d'invention paiement", () => {
    const r = runSecuredTool(
      {
        plan: "standard_plus",
        app: {
          today: "2026-10-13",
          factures: [{ id: "X", statut: "en attente", echeance: "2026-01-01" }],
        },
      },
      "detect_overdue"
    );
    expect(r.status).toBe("OK");
    expect(r.data.changed[0].id).toBe("X");
    expect(r.limits).toMatch(/paiement inventé/i);
  });

  it("prepare_payment_reminder BLOCKED sans Pro+", () => {
    const r = runSecuredTool(
      {
        plan: "essentiel",
        app: { factures: [{ id: "1", client: "Acme", statut: "en retard" }] },
      },
      "prepare_payment_reminder",
      { invoiceId: "1", channel: "draft_only" }
    );
    expect(r.status).toBe("BLOCKED");
    expect(r.blockedReason || r.reason).toBe("PLAN_REQUIRED");
  });

  it("chatbot parse outil: + refuse hors allowlist", () => {
    const { reply } = respond("outil:run_sql", createChatState({ plan: "pro_plus" }));
    expect(reply.blocked).toBe(true);
    expect(reply.intent).toBe("secured_tool");
  });

  it("explain_confidence CONFIRMED vs ESTIMATE", () => {
    const r = runSecuredTool({}, "explain_confidence", { status: "ESTIMATE" });
    expect(r.data.explanation).toMatch(/Estimation/i);
  });

  it("action history locale isole les entrées", () => {
    const h = createLocalActionHistory(3);
    h.push({ kind: "ask" });
    h.push({ kind: "remind_invoice" });
    expect(h.list()).toHaveLength(2);
    h.clear();
    expect(h.list()).toHaveLength(0);
  });

  it("write tools list exists for READ_ONLY gate (A4+ names not executed)", () => {
    expect(WRITE_TOOL_NAMES).toContain("commit_ocr_expense");
    expect(WRITE_TOOL_NAMES).toContain("draft_journal_entry");
    expect(isSecuredToolAllowed("draft_journal_entry")).toBe(false);
  });

  it("journal minimal toolName/argsHash/status/requestId", () => {
    clearToolJournal();
    runSecuredTool({ plan: "pro_plus", userId: "u1" }, "get_profile_summary", {}, {
      context: { userId: "u1", requestId: "req-test-1" },
    });
    const j = getToolJournal();
    expect(j.length).toBeGreaterThan(0);
    expect(j[j.length - 1]).toMatchObject({
      toolName: "get_profile_summary",
      status: "OK",
      requestId: "req-test-1",
    });
    expect(j[j.length - 1].argsHash).toMatch(/^h/);
  });
});
