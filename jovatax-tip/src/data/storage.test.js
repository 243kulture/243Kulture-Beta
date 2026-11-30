import { describe, expect, it } from "vitest";
import { buildObjectPath } from "./storage.js";

describe("storage paths", () => {
  it("isole par user_id en préfixe", () => {
    const p = buildObjectPath("uuid-a", "expenses", "D-1", "ticket.jpg");
    expect(p.startsWith("uuid-a/")).toBe(true);
    expect(p).not.toContain("uuid-b");
  });
});
