// @ts-check
import { catalogCanUse } from "./planCatalog.js";
import { getSupabase } from "../lib/supabase.js";

/**
 * Relances paiement Pro+ — uniquement via provider réel.
 * Sans email/send provider : status BLOCKED (honnête).
 * Suivi paiements : sources connectées réelles uniquement — jamais inventer une transaction.
 */

export const EMAIL_SEND_PROVIDER_CONFIGURED = () =>
  import.meta.env.VITE_EMAIL_SEND_READY === "true";

export const BANK_INTEGRATION_CONFIGURED = () =>
  import.meta.env.VITE_BANK_PSD2_READY === "true";

/**
 * @param {{ plan: string, invoiceId: string, clientEmail?: string, previousReminders?: { invoiceId: string, sentAt: string, channel: string }[], now?: Date, minHoursBetween?: number }} input
 */
export function preparePaymentReminder(input) {
  if (!catalogCanUse(input.plan, "payment_reminders")) {
    return { status: "BLOCKED", reason: "PLAN_REQUIRED", message: "Les relances clients sont réservées à Pro+." };
  }
  if (!EMAIL_SEND_PROVIDER_CONFIGURED()) {
    return {
      status: "BLOCKED",
      reason: "NO_EMAIL_PROVIDER",
      message:
        "Aucun fournisseur d'envoi e-mail configuré (VITE_EMAIL_SEND_READY). Relance non envoyée — aucun faux succès.",
    };
  }
  if (!input.clientEmail) {
    return { status: "BLOCKED", reason: "NO_CLIENT_EMAIL", message: "Adresse e-mail client manquante." };
  }
  const minHours = input.minHoursBetween ?? 48;
  const now = input.now || new Date();
  const prev = (input.previousReminders || []).filter((r) => r.invoiceId === input.invoiceId);
  const recent = prev.find((r) => now.getTime() - new Date(r.sentAt).getTime() < minHours * 3600_000);
  if (recent) {
    return {
      status: "BLOCKED",
      reason: "DUPLICATE_PREVENTION",
      message: `Relance déjà envoyée récemment (${recent.sentAt}). Prochaine possible après ${minHours} h.`,
      lastReminder: recent,
    };
  }
  return {
    status: "READY",
    payload: {
      invoiceId: input.invoiceId,
      clientEmail: input.clientEmail,
      channel: "email",
      preparedAt: now.toISOString(),
    },
  };
}

/**
 * @param {{ plan: string, invoiceId: string, jovataxPayments?: { invoiceId: string, status: string, amount?: number, source: string, verifiedAt?: string }[], bankTransactions?: any[] | null }} input
 */
export function detectPaymentStatus(input) {
  if (!catalogCanUse(input.plan, "payment_tracking")) {
    return { status: "BLOCKED", reason: "PLAN_REQUIRED", paid: false };
  }

  const local = (input.jovataxPayments || []).filter((p) => p.invoiceId === input.invoiceId);
  const paidLocal = local.find((p) => p.status === "paid" && p.source && p.source !== "invented");

  if (BANK_INTEGRATION_CONFIGURED() && Array.isArray(input.bankTransactions)) {
    const bankHit = input.bankTransactions.find(
      (t) => t.invoiceId === input.invoiceId && t.status === "matched" && t.verified === true
    );
    if (bankHit) {
      return {
        status: "PAID",
        paid: true,
        source: "bank_connected",
        confidence: "CONFIRMED",
        detail: "Paiement apparié via source bancaire connectée vérifiée.",
        transaction: bankHit,
      };
    }
  }

  if (paidLocal) {
    return {
      status: "PAID",
      paid: true,
      source: "jovatax_payment_data",
      confidence: "CONFIRMED",
      detail: "Paiement enregistré dans les données Jovatax (pas de vérification bancaire externe).",
      payment: paidLocal,
      limits: BANK_INTEGRATION_CONFIGURED()
        ? null
        : "Sans intégration bancaire : suivi limité aux données de paiement Jovatax uniquement.",
    };
  }

  if (!BANK_INTEGRATION_CONFIGURED()) {
    return {
      status: "UNPAID_OR_UNKNOWN",
      paid: false,
      source: "jovatax_payment_data_only",
      confidence: "ESTIMATE",
      detail:
        "Aucune preuve de paiement dans les données Jovatax. Intégration bancaire absente — impossible de confirmer un virement externe. Jamais d'invention de transaction.",
      limits: "BLOCKED_BANK_VERIFY",
    };
  }

  return {
    status: "UNPAID_OR_UNKNOWN",
    paid: false,
    source: "bank_connected_no_match",
    confidence: "ESTIMATE",
    detail: "Source bancaire connectée : aucun appariement vérifié pour cette facture.",
  };
}

/**
 * Anti double-relance (pure).
 * @param {{ invoiceId: string, sentAt: string }[]} history
 * @param {string} invoiceId
 * @param {Date} [now]
 * @param {number} [minHours]
 */
export function wouldDuplicateReminder(history, invoiceId, now = new Date(), minHours = 48) {
  return (history || []).some(
    (r) => r.invoiceId === invoiceId && now.getTime() - new Date(r.sentAt).getTime() < minHours * 3600_000
  );
}

/**
 * Enregistre une tentative de relance côté serveur (toujours BLOCKED sans provider e-mail).
 * @param {{ invoiceId: string, clientEmail?: string, force?: boolean }} input
 */
export async function recordPaymentReminderOnServer(input) {
  const sb = getSupabase();
  if (!sb) {
    return {
      status: "BLOCKED",
      reason: "NO_SUPABASE",
      message: "Supabase indisponible — relance non enregistrée (aucun envoi simulé).",
    };
  }
  const { data, error } = await sb.rpc("jovatax_record_payment_reminder", {
    p_invoice_id: input.invoiceId,
    p_client_email: input.clientEmail || null,
    p_force: !!input.force,
  });
  if (error) {
    return { status: "BLOCKED", reason: error.message, message: "Échec enregistrement relance — aucun envoi simulé." };
  }
  return {
    status: data?.status || "BLOCKED",
    reason: data?.reason || "NO_EMAIL_PROVIDER",
    message: data?.message || "Relance non envoyée — provider e-mail absent.",
    server: true,
    raw: data,
  };
}

/**
 * Marquage local honnête (assistant) — jamais « relancée » sans provider.
 * @param {{ plan: string, invoiceId: string, clientEmail?: string }} input
 */
export function localReminderMark(input) {
  const prep = preparePaymentReminder(input);
  if (prep.status === "BLOCKED") {
    return {
      ...prep,
      invoiceStatus: "relance_bloquee",
      honestLabel: "Relance non envoyée (BLOCKED)",
    };
  }
  return {
    ...prep,
    invoiceStatus: "relance_prete",
    honestLabel: "Relance prête — envoi via provider uniquement",
  };
}
