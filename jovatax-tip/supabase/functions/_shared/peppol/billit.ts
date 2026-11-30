import type { ParticipantLookupResult, PeppolEnv, SendResult } from "./types.ts";

export async function billitSendXml(env: PeppolEnv, ublXml: string): Promise<SendResult> {
  if (!env.billitParty || !env.billitSecret) {
    return { ok: false, error: "Billit credentials missing" };
  }
  const url = `${env.baseUrl.replace(/\/$/, "")}/v1/peppol/sendxml`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      PartyID: env.billitParty,
      ApiKey: env.billitSecret,
    },
    body: JSON.stringify({ XML: ublXml }),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* XML or plain text */
  }
  if (!res.ok) {
    return { ok: false, error: json?.message || text.slice(0, 500) || `HTTP ${res.status}`, raw: text, retryable: res.status >= 500 };
  }
  const apMessageId =
    json?.InboxItemID ||
    json?.inboxItemID ||
    json?.MessageId ||
    json?.messageId ||
    json?.Id ||
    json?.id ||
    (text.match(/<(?:InboxItemID|MessageId)[^>]*>([^<]+)/i)?.[1] ?? null);
  if (!apMessageId) {
    return { ok: false, error: "Réponse Billit sans InboxItemID/MessageId — pas de preuve d'envoi", raw: text };
  }
  return { ok: true, apMessageId: String(apMessageId), raw: json ?? text };
}

export async function billitParticipantLookup(env: PeppolEnv, participantId: string): Promise<ParticipantLookupResult> {
  const id = participantId.replace(/\s/g, "");
  const url = `${env.baseUrl.replace(/\/$/, "")}/v1/peppol/participantInformation/${encodeURIComponent(id)}`;
  const res = await fetch(url, {
    headers: {
      PartyID: env.billitParty || "",
      ApiKey: env.billitSecret || "",
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { registered: false, error: data?.message || `HTTP ${res.status}`, raw: data };
  const caps = JSON.stringify(data).toLowerCase();
  return {
    registered: Boolean(data?.Registered ?? data?.registered ?? caps.includes("true")),
    supportsBis3Invoice: caps.includes("bisv3invoice"),
    raw: data,
  };
}
