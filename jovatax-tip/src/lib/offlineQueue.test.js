import { describe, expect, it, beforeEach } from "vitest";
import {
  enqueueOfflineWrite,
  readOfflineQueue,
  flushOfflineQueue,
  clearOfflineQueue,
  writeOfflineQueue,
} from "./offlineQueue.js";

describe("offline queue resume", () => {
  beforeEach(() => {
    clearOfflineQueue();
  });

  it("enqueues and replaces same table+user", () => {
    enqueueOfflineWrite({ kind: "entity_sync", table: "jovatax_invoices", userId: "u1", items: [{ id: "1" }] });
    enqueueOfflineWrite({ kind: "entity_sync", table: "jovatax_invoices", userId: "u1", items: [{ id: "2" }] });
    const q = readOfflineQueue();
    expect(q).toHaveLength(1);
    expect(q[0].items[0].id).toBe("2");
  });

  it("flushes and clears on success (offline mid-edit resume)", async () => {
    writeOfflineQueue([
      { kind: "entity_sync", table: "jovatax_expenses", userId: "u1", items: [{ id: "e1", amount: 12 }] },
    ]);
    const seen = [];
    const result = await flushOfflineQueue(async (job) => {
      seen.push(job.items[0].id);
    });
    expect(seen).toEqual(["e1"]);
    expect(result.flushed).toBe(1);
    expect(readOfflineQueue()).toHaveLength(0);
  });

  it("keeps failed jobs", async () => {
    writeOfflineQueue([{ kind: "entity_sync", table: "t", userId: "u", items: [] }]);
    const result = await flushOfflineQueue(async () => {
      throw new Error("network");
    });
    expect(result.remaining).toBe(1);
    expect(readOfflineQueue()).toHaveLength(1);
  });
});
