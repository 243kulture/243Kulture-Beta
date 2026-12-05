import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import {
  mapBillitFlowStateToPeppolStatus,
  parseBillitWebhookPayload,
  verifyBillitWebhookSignature,
} from "./billitWebhook.js";

describe("Billit webhook signature + payload", () => {
  it("accepte une signature HMAC Billit-Signature valide", () => {
    const secret = "test-webhook-secret";
    const rawBody = JSON.stringify({ OrderID: 42, EntityType: "Message" });
    const t = "1657133145";
    const s = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
    const v = verifyBillitWebhookSignature(secret, `t=${t},s=${s}`, rawBody, {
      nowSeconds: 1657133145,
    });
    expect(v.ok).toBe(true);
  });

  it("rejette une signature altérée", () => {
    const secret = "test-webhook-secret";
    const rawBody = '{"a":1}';
    const t = "1657133145";
    const s = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
    const v = verifyBillitWebhookSignature(secret, `t=${t},s=${s}dead`, rawBody, {
      nowSeconds: 1657133145,
    });
    expect(v.ok).toBe(false);
  });

  it("parse OrderID et EInvoiceFlowState", () => {
    const p = parseBillitWebhookPayload({
      UpdatedEntityType: "Message",
      WebhookUpdateTypeTC: "U",
      EntityDetail: {
        OrderMessage: { OrderID: 2615999, Success: true, MessageDirection: "Outgoing" },
        AdditionalMessageInformation: { EInvoiceFlowState: "Delivered" },
      },
    });
    expect(p.orderId).toBe("2615999");
    expect(p.flowState).toBe("Delivered");
    expect(mapBillitFlowStateToPeppolStatus(p.flowState)).toBe("delivered");
    expect(mapBillitFlowStateToPeppolStatus("Refused")).toBe("rejected");
    expect(mapBillitFlowStateToPeppolStatus("Sent")).toBe("submitted");
  });
});
