import { describe, expect, it } from "vitest";
import {
  computeQuotaStatus,
  appendExchangeIdempotent,
  consumeAiExchange,
  proPlusAbuseGuard,
} from "./aiQuota.js";

function ex(i, minutesAgo, key = `k${i}`) {
  return {
    idempotencyKey: key,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    status: "counted",
  };
}

describe("aiQuota sliding 5h", () => {
  it("Essentiel : limite 10", () => {
    const list = Array.from({ length: 10 }, (_, i) => ex(i, i));
    const q = computeQuotaStatus(list, "essentiel");
    expect(q.atLimit).toBe(true);
    expect(q.remaining).toBe(0);
    expect(q.limit).toBe(10);
  });

  it("Standard : limite 25", () => {
    const list = Array.from({ length: 24 }, (_, i) => ex(i, i));
    const q = computeQuotaStatus(list, "standard");
    expect(q.atLimit).toBe(false);
    expect(q.remaining).toBe(1);
    expect(q.limit).toBe(25);
  });

  it("ignore échanges hors fenêtre 5h", () => {
    const list = [ex(0, 6 * 60), ex(1, 10)];
    const q = computeQuotaStatus(list, "essentiel");
    expect(q.used).toBe(1);
  });

  it("idempotence : pas de double-comptage", () => {
    let list = [];
    const a = appendExchangeIdempotent(list, { idempotencyKey: "same" });
    list = a.exchanges;
    const b = appendExchangeIdempotent(list, { idempotencyKey: "same" });
    expect(a.counted).toBe(true);
    expect(b.counted).toBe(false);
    expect(b.reason).toBe("duplicate");
    expect(b.exchanges).toHaveLength(1);
  });

  it("erreurs techniques / replay non comptés", () => {
    const list = [];
    expect(appendExchangeIdempotent(list, { idempotencyKey: "x", technicalError: true }).counted).toBe(false);
    expect(appendExchangeIdempotent(list, { idempotencyKey: "y", replay: true }).counted).toBe(false);
  });

  it("consume local refuse au-delà de 10", async () => {
    let local = Array.from({ length: 10 }, (_, i) => ex(i, i));
    const r = await consumeAiExchange({
      plan: "essentiel",
      idempotencyKey: "new-one-xxxxx",
      localExchanges: local,
      persistence: false,
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("quota_exceeded");
    expect(r.upgradeSuggested).toBe(true);
  });

  it("concurrent-like : même clé → un seul count", async () => {
    const key = "concurrent-key-01";
    const a = await consumeAiExchange({ plan: "standard", idempotencyKey: key, localExchanges: [], persistence: false });
    const b = await consumeAiExchange({
      plan: "standard",
      idempotencyKey: key,
      localExchanges: a.exchanges,
      persistence: false,
    });
    expect(a.counted).toBe(true);
    expect(b.counted).toBe(false);
    expect(b.reason).toBe("duplicate");
    expect(b.exchanges).toHaveLength(1);
  });

  it("Pro+ unlimited + abuse soft cap", () => {
    const q = computeQuotaStatus([ex(0, 1)], "pro_plus");
    expect(q.unlimited).toBe(true);
    expect(q.atLimit).toBe(false);
    expect(proPlusAbuseGuard(400).blocked).toBe(true);
    expect(proPlusAbuseGuard(10).blocked).toBe(false);
  });

  it("resetsAt = oldest + 5h", () => {
    const oldest = new Date(Date.now() - 60 * 60_000);
    const q = computeQuotaStatus(
      [{ idempotencyKey: "a", createdAt: oldest.toISOString(), status: "counted" }],
      "essentiel"
    );
    expect(q.resetsAt).toBeTruthy();
    const delta = new Date(q.resetsAt).getTime() - oldest.getTime();
    expect(delta).toBe(5 * 3600_000);
  });
});
