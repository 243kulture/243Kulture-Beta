// @ts-check
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Vérifie l'en-tête Billit-Signature (HMAC-SHA256).
 * Format : `t=<unix>,s=<hex>` — doc Billit Verify Signature.
 * @param {string} secret
 * @param {string | null | undefined} signatureHeader
 * @param {string} rawBody corps brut reçu (JSON string exact)
 * @param {{ maxSkewSeconds?: number, nowSeconds?: number }} [opts]
 */
export function verifyBillitWebhookSignature(secret, signatureHeader, rawBody, opts = {}) {
  if (!secret || !signatureHeader || typeof rawBody !== "string") {
    return { ok: false, reason: "missing_secret_or_signature_or_body" };
  }
  /** @type {Record<string, string>} */
  const parts = {};
  for (const chunk of String(signatureHeader).split(",")) {
    const idx = chunk.indexOf("=");
    if (idx === -1) continue;
    parts[chunk.slice(0, idx).trim()] = chunk.slice(idx + 1).trim();
  }
  const t = parts.t;
  const s = parts.s;
  if (!t || !s) return { ok: false, reason: "malformed_billit_signature" };

  const maxSkew = opts.maxSkewSeconds ?? 300;
  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ts = Number(t);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > maxSkew) {
    return { ok: false, reason: "timestamp_out_of_tolerance" };
  }

  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  try {
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(s, "utf8");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, reason: "signature_mismatch" };
    }
  } catch {
    return { ok: false, reason: "signature_compare_error" };
  }
  return { ok: true };
}

/**
 * Extrait OrderID / EInvoiceFlowState du payload webhook Billit (Message).
 * @param {any} payload
 */
export function parseBillitWebhookPayload(payload) {
  const detail = payload?.EntityDetail || {};
  const orderMessage = detail.OrderMessage || detail;
  const additional =
    detail.AdditionalMessageInformation ||
    orderMessage?.MessageAdditionalInformation ||
    detail.MessageAdditionalInformation ||
    {};
  const orderId =
    orderMessage?.OrderID ??
    detail?.OrderID ??
    payload?.OrderID ??
    payload?.apMessageId ??
    payload?.messageId ??
    payload?.MessageId ??
    null;
  const flowState = additional?.EInvoiceFlowState || null;
  const success = orderMessage?.Success;
  const direction = orderMessage?.MessageDirection || null;
  return {
    orderId: orderId != null ? String(orderId) : null,
    flowState: flowState ? String(flowState) : null,
    success: typeof success === "boolean" ? success : null,
    direction,
    updatedEntityType: payload?.UpdatedEntityType || null,
    webhookUpdateType: payload?.WebhookUpdateTypeTC || null,
  };
}

/**
 * Mappe EInvoiceFlowState Billit → statut réseau Jovatax.
 * @param {string | null} flowState
 * @param {boolean | null} [success]
 */
export function mapBillitFlowStateToPeppolStatus(flowState, success = null) {
  const s = (flowState || "").toLowerCase();
  if (s === "delivered" || s === "accepted") return "delivered";
  if (s === "refused") return "rejected";
  if (s === "sent") return "submitted";
  if (success === false) return "rejected";
  if (success === true) return "submitted";
  return null;
}
