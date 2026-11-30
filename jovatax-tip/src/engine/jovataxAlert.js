// @ts-check
import { round2 } from "./core/math.js";
import { isPeppolOperational } from "../peppol/config.js";

/**
 * @typedef {Object} JovataxAlert
 * @property {string} id
 * @property {"deadline"|"reserve"|"anomaly"|"document"|"peppol"|"cash"} kind
 * @property {"info"|"warning"|"urgent"} severity
 * @property {string} title
 * @property {string} message
 * @property {"ESTIMATE"|"CONFIRMED"|"MISSING_INFORMATION"|"ACCOUNTANT_REQUIRED"|"BLOCKED"} status
 */

/**
 * Alertes basées sur les données réelles du dossier (complément au conseiller).
 * @param {{ dashboardRun?: any, factures?: any[], depenses?: any[], today?: string }} input
 */
export function buildJovataxAlerts(input) {
  const today = input.today || new Date().toISOString().slice(0, 10);
  const days = (d) => Math.round((new Date(`${d}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000);
  /** @type {JovataxAlert[]} */
  const alerts = [];
  const r = input.dashboardRun?.result;
  if (!r) return alerts;

  const dl = r.analysis?.vatDeadline;
  if (dl?.due && (r.tva ?? 0) > 0) {
    const left = days(dl.due);
    if (left >= 0 && left <= 30) {
      alerts.push({
        id: "alert_vat_deadline",
        kind: "deadline",
        severity: left <= 7 ? "urgent" : "warning",
        title: `TVA ${dl.quarter}`,
        message: `Déclaration à prévoir avant le ${dl.due.split("-").reverse().join("/")} — réserve ${round2(r.tva)} €.`,
        status: "ESTIMATE",
      });
    }
  }

  if (r.aToi !== undefined && r.solde > 0 && r.tva + r.cotis + r.impots > r.solde) {
    alerts.push({
      id: "alert_reserve_tension",
      kind: "reserve",
      severity: "urgent",
      title: "Réserves supérieures au solde",
      message: "Les montants réservés (TVA, cotisations, impôt) dépassent le solde affiché. Ne pas considérer le net disponible comme libre.",
      status: "ESTIMATE",
    });
  }

  (input.factures || [])
    .filter((f) => {
      if (f.statut === "en retard") return true;
      if (!f.echeance || f.archived) return false;
      const st = String(f.statut || "").toLowerCase();
      if (st === "payée" || st === "payee" || st === "annulée" || st === "annulee") return false;
      return f.echeance.slice(0, 10) < today.slice(0, 10);
    })
    .slice(0, 3)
    .forEach((f) => {
      alerts.push({
        id: `alert_late_${f.id}`,
        kind: "cash",
        severity: "warning",
        title: `Facture ${f.id} en retard`,
        message: `${f.client || ""} — échéance ${f.echeance} dépassée (données dossier).`,
        status: "CONFIRMED",
      });
    });

  (input.depenses || [])
    .filter((d) => d.tva > 0 && d.hasInvoice === false)
    .slice(0, 3)
    .forEach((d) => {
      alerts.push({
        id: `alert_no_invoice_${d.id}`,
        kind: "document",
        severity: "warning",
        title: "Justificatif manquant",
        message: `${d.marchand || d.id} : TVA saisie sans facture — récupération TVA à risque.`,
        status: "MISSING_INFORMATION",
      });
    });

  const peppolPros = (input.factures || []).filter((f) => f.peppol || f.numeroEntreprise);
  if (peppolPros.length && !isPeppolOperational()) {
    alerts.push({
      id: "alert_peppol_blocked",
      kind: "peppol",
      severity: "info",
      title: "Peppol : envoi bloqué",
      message:
        "Factures B2B belges : obligation facture structurée via Peppol (depuis 01/01/2026). Jovatax ne peut pas émettre sur le réseau tant que le point d'accès n'est pas configuré.",
      status: "BLOCKED",
    });
  }

  peppolPros
    .filter((f) => f.peppolStatus && f.peppolStatus !== "sent" && f.peppolStatus !== "accepted")
    .slice(0, 2)
    .forEach((f) => {
      alerts.push({
        id: `alert_peppol_invoice_${f.id}`,
        kind: "peppol",
        severity: "warning",
        title: `Peppol · ${f.id}`,
        message: `Statut : ${f.peppolStatus || "non transmis"} — pas d'envoi réel sans Access Point.`,
        status: f.peppolStatus === "blocked" ? "BLOCKED" : "ESTIMATE",
      });
    });

  const openQ = r.analysis?.openQuestions;
  if (openQ?.length) {
    alerts.push({
      id: "alert_profile_incomplete",
      kind: "anomaly",
      severity: "info",
      title: "Profil fiscal incomplet",
      message: openQ[0]?.question || "Complète ton profil pour affiner les réserves.",
      status: "MISSING_INFORMATION",
    });
  }

  return alerts.sort((a, b) => {
    const w = { urgent: 0, warning: 1, info: 2 };
    return w[a.severity] - w[b.severity];
  });
}

const ALERT_TO_ADVISOR_IDS = {
  alert_vat_deadline: ["vat_deadline"],
  alert_reserve_tension: ["cash_tension"],
};

/**
 * Retire les conseils redondants avec le fil d'alertes (Alert = temporel/actionnable).
 * @param {Array<{ id: string }>} advisorItems
 * @param {Array<{ id: string }>} alerts
 */
export function dedupeAdvisorWithAlerts(advisorItems, alerts) {
  const alertIds = new Set(alerts.map((a) => a.id));
  const drop = new Set();
  alertIds.forEach((aid) => {
    (ALERT_TO_ADVISOR_IDS[aid] || []).forEach((d) => drop.add(d));
  });
  alerts.forEach((a) => {
    if (a.id.startsWith("alert_late_")) drop.add(`late_${a.id.replace("alert_late_", "")}`);
  });
  return advisorItems.filter((i) => !drop.has(i.id));
}
