// @ts-check

/** @typedef {'draft'|'ubl_ready'|'validation_failed'|'ready_to_send'|'submitting'|'submitted'|'delivered'|'rejected'|'failed_retryable'|'emission_blocked'} PeppolNetworkStatus */

export const TERMINAL = new Set(["delivered", "rejected", "validation_failed"]);

const ALLOWED = {
  draft: ["ubl_ready", "validation_failed", "emission_blocked"],
  ubl_ready: ["ready_to_send", "validation_failed", "submitting", "emission_blocked"],
  ready_to_send: ["submitting", "validation_failed"],
  submitting: ["submitted", "rejected", "failed_retryable"],
  submitted: ["delivered", "rejected", "failed_retryable"],
  failed_retryable: ["submitting", "rejected"],
  emission_blocked: ["ready_to_send", "ubl_ready"],
  validation_failed: ["ubl_ready", "draft"],
  rejected: ["ready_to_send"],
  delivered: [],
};

/** @param {PeppolNetworkStatus} from @param {PeppolNetworkStatus} to */
export function canTransitionPeppol(from, to) {
  return (ALLOWED[from] || []).includes(to);
}

/**
 * @param {{ ok: boolean, apMessageId?: string, delivered?: boolean, retryable?: boolean, error?: string }} ap
 * @returns {{ status: PeppolNetworkStatus, userMessage: string }}
 */
export function mapApResponseToStatus(ap) {
  if (ap.delivered && ap.apMessageId) {
    return { status: "delivered", userMessage: "Accusé de livraison reçu via l'Access Point." };
  }
  if (ap.ok && ap.apMessageId) {
    return { status: "submitted", userMessage: "Transmis au réseau Peppol — en attente d'accusé final." };
  }
  if (ap.retryable) {
    return { status: "failed_retryable", userMessage: ap.error || "Échec temporaire — réessayez plus tard." };
  }
  return { status: "rejected", userMessage: ap.error || "Rejeté par l'Access Point." };
}

/** Jamais « sent » sans identifiant AP réel. */
export function isProvenNetworkSubmission(status, apMessageId) {
  return (status === "submitted" || status === "delivered") && Boolean(apMessageId);
}
