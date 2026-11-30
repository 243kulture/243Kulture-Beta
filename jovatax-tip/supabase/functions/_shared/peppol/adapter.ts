import { billitParticipantLookup, billitSendXml } from "./billit.ts";
import type { ParticipantLookupResult, PeppolEnv, SendResult } from "./types.ts";

export async function apSendDocument(env: PeppolEnv, ublXml: string): Promise<SendResult> {
  if (!env.configured) {
    return { ok: false, error: `AP not configured: ${env.missing.join(", ")}` };
  }
  if (env.provider === "billit") return billitSendXml(env, ublXml);
  if (env.provider === "storecove") {
    return { ok: false, error: "Storecove adapter non implémenté — utiliser PEPPOL_AP_PROVIDER=billit ou compléter adapter" };
  }
  return { ok: false, error: "PEPPOL_AP_PROVIDER invalide" };
}

export async function apLookupParticipant(env: PeppolEnv, participantId: string): Promise<ParticipantLookupResult> {
  if (!env.configured) return { registered: false, error: env.missing.join(", ") };
  if (env.provider === "billit") return billitParticipantLookup(env, participantId);
  return { registered: false, error: "Provider non supporté" };
}
