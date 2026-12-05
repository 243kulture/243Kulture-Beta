// @ts-check
import { runPeppolPipeline } from "./pipeline.js";
import { invokePeppolSend } from "./peppolClient.js";
import { isProvenNetworkSubmission, mapApResponseToStatus } from "./stateMachine.js";
import { isPeppolEdgeEnabled } from "./config.js";

/**
 * @param {{ invoice: any, seller: { enterpriseNumber?: string, name?: string }, profile?: any }} input
 */
export function preparePeppolOutbound(input) {
  const pipe = runPeppolPipeline(input);
  return {
    outcome: pipe.outcome,
    peppolStatus: pipe.peppolStatus,
    reason: pipe.reason,
    ublXml: pipe.ublXml,
    checkFlags: pipe.checkFlags,
    stages: pipe.stages,
    legalNote: pipe.legalNote,
  };
}

/**
 * Transmission réelle — uniquement via Edge + AP configuré côté serveur.
 * @param {{ invoice: any, seller: any, profile?: any }} input
 */
export async function transmitPeppolInvoice(input) {
  const prep = preparePeppolOutbound(input);
  if (prep.peppolStatus === "validation_failed") {
    return { outcome: "BLOCKED", peppolStatus: prep.peppolStatus, reason: prep.reason, stages: prep.stages };
  }
  if (!isPeppolEdgeEnabled()) {
    return {
      outcome: "BLOCKED",
      peppolStatus: "emission_blocked",
      reason: "Activez VITE_PEPPOL_EDGE_ENABLED après déploiement des fonctions Edge.",
      actionRequired: "Déployer peppol-send et secrets AP (voir peppol-runbook.md).",
    };
  }

  const res = await invokePeppolSend({
    invoiceId: input.invoice.id,
    invoice: input.invoice,
    seller: input.seller,
    profile: input.profile,
  });

  if (res.status === 503 || res.blocked) {
    return {
      outcome: "BLOCKED",
      peppolStatus: "emission_blocked",
      reason: res.error || res.actionRequired || "Access Point non configuré côté serveur",
      actionRequired: res.actionRequired || "BLOCKED — ACTION REQUIRED : configurer PEPPOL_AP_* sur Supabase",
    };
  }

  if (!res.ok) {
    const mapped = mapApResponseToStatus({ ok: false, error: res.error || "Rejet Access Point" });
    return { outcome: "BLOCKED", peppolStatus: mapped.status, reason: mapped.userMessage, details: res };
  }

  if (!isProvenNetworkSubmission(res.peppolStatus || res.status, res.apMessageId)) {
    return {
      outcome: "BLOCKED",
      peppolStatus: res.peppolStatus || "emission_blocked",
      reason: "Réponse Edge sans identifiant Access Point — pas de statut envoyé.",
      details: res,
    };
  }

  const mapped = mapApResponseToStatus({
    ok: true,
    apMessageId: res.apMessageId,
    delivered: res.peppolStatus === "delivered",
  });

  return {
    outcome: "SUBMITTED",
    peppolStatus: mapped.status,
    apMessageId: res.apMessageId,
    transmissionId: res.transmissionId,
    reason: mapped.userMessage,
  };
}
