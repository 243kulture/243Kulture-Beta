/** Vérification webhook Billit — aligné docs Verify Signature + Message statuses. */

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verifyBillitWebhookSignature(
  secret: string,
  signatureHeader: string | null,
  rawBody: string,
  opts: { maxSkewSeconds?: number; nowSeconds?: number } = {},
): Promise<{ ok: boolean; reason?: string }> {
  if (!secret || !signatureHeader || typeof rawBody !== "string") {
    return { ok: false, reason: "missing_secret_or_signature_or_body" };
  }
  const parts: Record<string, string> = {};
  for (const chunk of signatureHeader.split(",")) {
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

  const expected = await hmacSha256Hex(secret, `${t}.${rawBody}`);
  if (!timingSafeEqualHex(expected, s)) return { ok: false, reason: "signature_mismatch" };
  return { ok: true };
}

export function parseBillitWebhookPayload(payload: any) {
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
  return {
    orderId: orderId != null ? String(orderId) : null,
    flowState: flowState ? String(flowState) : null,
    success: typeof success === "boolean" ? success : null,
    direction: orderMessage?.MessageDirection || null,
  };
}

export function mapBillitFlowStateToStatus(flowState: string | null, success: boolean | null = null): string | null {
  const s = (flowState || "").toLowerCase();
  if (s === "delivered" || s === "accepted") return "delivered";
  if (s === "refused") return "rejected";
  if (s === "sent") return "submitted";
  if (success === false) return "rejected";
  if (success === true) return "submitted";
  return null;
}
