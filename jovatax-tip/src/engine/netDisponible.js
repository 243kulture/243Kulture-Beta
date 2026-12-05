// @ts-check
import { round2 } from "./core/math.js";

/**
 * Synthèse « Net disponible » à partir du dashboard TaxEngine (sans modifier computeDashboard).
 * @param {{ result: any, confidence?: { status?: string, message?: string } }} dashboardRun
 * @param {{ selfEmployedModule?: boolean }} [opts]
 */
export function computeNetDisponible(dashboardRun, opts = {}) {
  if (opts.selfEmployedModule === false) {
    return {
      hidden: true,
      disclaimer:
        "Le net disponible concerne l’activité indépendante (TVA, cotisations, trésorerie pro). Pour salarié/particulier, consulte les conseils IPP.",
    };
  }
  const r = dashboardRun.result;
  const annual = r.analysis?.annual;
  const reserves = {
    tva: r.tva ?? 0,
    cotis: r.cotis ?? 0,
    impots: r.impots ?? 0,
    total: round2((r.tva ?? 0) + (r.cotis ?? 0) + (r.impots ?? 0)),
  };
  const net = round2(Math.max(0, r.aToi ?? 0));
  const solde = r.solde ?? 0;
  const tension = reserves.total > solde && solde > 0;

  /** Projection prudente fin d'année : provision annuelle moins déjà réservé (YTD). */
  const provisionAnnuelle = annual?.provision ?? reserves.total;
  const projectionFinAnnee = round2(Math.max(0, solde - Math.max(0, provisionAnnuelle - reserves.total)));

  return {
    netDisponible: net,
    solde,
    reserves,
    encaisse: r.encaisse ?? 0,
    enAttente: r.attente ?? 0,
    tension,
    projection: {
      provisionAnnuelleEstimee: provisionAnnuelle,
      netDisponibleFinAnneeIndicatif: projectionFinAnnee,
      label: "Projection indicative — pas un montant définitif",
    },
    confidenceStatus: dashboardRun.confidence?.status ?? "ESTIMATE",
    confidenceMessage: dashboardRun.confidence?.message ?? "Basé sur tes factures, dépenses et profil — à valider avec ton comptable.",
    disclaimer: "Le net disponible est une estimation. Les montants dus à l'État peuvent différer après déclaration.",
  };
}
