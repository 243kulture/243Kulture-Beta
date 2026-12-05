// @ts-check
import { getSupabase, isSupabaseConfigured } from "../lib/supabase.js";

function functionsBase() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  if (!url) return null;
  return `${url.replace(/\/$/, "")}/functions/v1`;
}

async function authHeaders() {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase non configuré");
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Session requise pour Peppol");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

/**
 * @param {{ invoiceId: string, invoice: any, seller: any }} body
 */
export async function invokePeppolSend(body) {
  const base = functionsBase();
  if (!base || !isSupabaseConfigured()) {
    return { ok: false, blocked: true, actionRequired: "Configurer Supabase + déployer peppol-send", status: 503 };
  }
  const res = await fetch(`${base}/peppol-send`, { method: "POST", headers: await authHeaders(), body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, ...data };
}

/** @param {string} participantId */
export async function invokePeppolParticipantLookup(participantId) {
  const base = functionsBase();
  if (!base) return { ok: false, blocked: true, actionRequired: "Supabase URL manquante" };
  const res = await fetch(`${base}/peppol-participant-lookup`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ participantId }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, ...data };
}

/** @param {string} transmissionId */
export async function invokePeppolStatus(transmissionId) {
  const base = functionsBase();
  if (!base) return { ok: false, blocked: true };
  const res = await fetch(`${base}/peppol-status`, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ transmissionId }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, ...data };
}
