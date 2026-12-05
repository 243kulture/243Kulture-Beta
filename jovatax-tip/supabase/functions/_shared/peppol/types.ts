export type ApProvider = "billit" | "storecove" | "none";

export type SendResult =
  | { ok: true; apMessageId: string; raw?: unknown }
  | { ok: false; error: string; retryable?: boolean; raw?: unknown };

export type ParticipantLookupResult = {
  registered: boolean;
  supportsBis3Invoice?: boolean;
  raw?: unknown;
  error?: string;
};

export type PeppolEnv = {
  provider: ApProvider;
  baseUrl: string;
  billitParty?: string;
  billitSecret?: string;
  storecoveApiKey?: string;
  webhookSecret?: string;
};

export function loadPeppolEnv(): PeppolEnv & { configured: boolean; missing: string[] } {
  const provider = (Deno.env.get("PEPPOL_AP_PROVIDER") || "billit").toLowerCase() as ApProvider;
  const missing: string[] = [];
  const baseUrl = Deno.env.get("PEPPOL_AP_BASE_URL") || "";
  if (!baseUrl) missing.push("PEPPOL_AP_BASE_URL");

  if (provider === "billit") {
    if (!Deno.env.get("PEPPOL_BILLIT_PARTY")) missing.push("PEPPOL_BILLIT_PARTY");
    if (!Deno.env.get("PEPPOL_BILLIT_API_KEY")) missing.push("PEPPOL_BILLIT_API_KEY");
  }
  if (provider === "storecove") {
    if (!Deno.env.get("PEPPOL_STORECOVE_API_KEY")) missing.push("PEPPOL_STORECOVE_API_KEY");
  }

  return {
    provider,
    baseUrl,
    billitParty: Deno.env.get("PEPPOL_BILLIT_PARTY"),
    billitSecret: Deno.env.get("PEPPOL_BILLIT_API_KEY"),
    storecoveApiKey: Deno.env.get("PEPPOL_STORECOVE_API_KEY"),
    webhookSecret: Deno.env.get("PEPPOL_WEBHOOK_SECRET"),
    configured: missing.length === 0,
    missing,
  };
}
