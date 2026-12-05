// @ts-check
import { buildUblInvoiceXml } from "./ubl.js";
import { isPeppolEdgeEnabled, peppolReadiness } from "./config.js";
import { checkInvoice } from "../engine/jovataxCheck.js";
import { normalizePeppolSeller, sellerPeppolReadiness } from "./seller.js";
import { validateUblStructure } from "./validation.js";

/**
 * Pipeline Peppol — émission réseau uniquement via Edge (jamais simulée localement).
 * @param {{ invoice: any, seller: { enterpriseNumber?: string, name?: string, [key: string]: any }, profile?: any }} input
 */
export function runPeppolPipeline(input) {
  const inv = input.invoice;
  const seller = normalizePeppolSeller(input.seller, input.profile);
  const check = checkInvoice({
    clientType: "pro",
    numeroEntreprise: inv.numeroEntreprise,
    tauxTva: inv.tva ?? inv.tauxTva ?? 21,
    ht: inv.ht,
  }).result;

  const stages = {
    ubl: { status: "pending" },
    validation: { status: "pending" },
    apConnection: { status: "pending" },
    emission: { status: "pending" },
    reception: { status: "not_applicable" },
  };

  if (check.flags?.length) {
    stages.validation = { status: "failed", flags: check.flags };
    return finalize("validation_failed", stages, null, check.flags, "Corrigez les alertes Jovatax Check avant Peppol.");
  }
  stages.validation = { status: "ok" };

  const sellerReady = sellerPeppolReadiness(seller);
  if (!sellerReady.ready) {
    stages.validation = { status: "failed", flags: sellerReady.missing.map((m) => ({ code: "SELLER_IDENTITY", severity: "warning", message: m })) };
    return finalize("validation_failed", stages, null, stages.validation.flags, "Identité vendeur incomplète pour Peppol.");
  }

  const ublXml = buildUblInvoiceXml({ ...inv, tauxTva: inv.tva ?? inv.tauxTva ?? 21 }, seller);
  const ublVal = validateUblStructure(ublXml);
  if (!ublVal.ok) {
    stages.ubl = { status: "failed", errors: ublVal.errors };
    return finalize("validation_failed", stages, ublXml, check.flags, ublVal.errors.map((e) => e.message).join(" "));
  }
  stages.ubl = { status: "ok", bytes: ublXml?.length || 0 };

  const readiness = peppolReadiness();
  if (!isPeppolEdgeEnabled()) {
    stages.apConnection = { status: "blocked", missing: readiness.missing };
    stages.emission = { status: "blocked", reason: "Edge Peppol non activée (VITE_PEPPOL_EDGE_ENABLED)" };
    return finalize("emission_blocked", stages, ublXml, check.flags, readiness.missing.join(", ") || "Edge Peppol");
  }

  stages.apConnection = { status: "edge_ready" };
  stages.emission = { status: "ready_to_send", reason: "Appeler peppol-send (Edge) — credentials AP côté serveur uniquement" };

  return finalize("ready_to_send", stages, ublXml, check.flags, stages.emission.reason);
}

function finalize(peppolStatus, stages, ublXml, checkFlags, reason) {
  const blocked = ["emission_blocked", "validation_failed"].includes(peppolStatus);
  return {
    outcome: blocked ? "BLOCKED" : "READY",
    peppolStatus,
    stages,
    ublXml,
    checkFlags,
    reason,
    legalNote:
      "Peppol BETA : EXPERIMENTAL / SANDBOX BLOCKED. B2B belge EN 16931. Jamais de statut « envoyé » sans identifiant Access Point réel (apMessageId).",
  };
}
