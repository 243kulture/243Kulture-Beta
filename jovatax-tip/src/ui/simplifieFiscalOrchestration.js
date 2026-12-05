// @ts-check
import { computeDashboard } from "../engine/taxEngine.js";
import { computeNetDisponible } from "../engine/netDisponible.js";
import { buildJovataxAlerts } from "../engine/jovataxAlert.js";
import { advise } from "../engine/advisorEngine.js";
import { dashboardTaxpayerType } from "../engine/multiProfile/taxProfileState.js";
import { setField, getValue } from "../engine/profile.js";
import { round2 } from "../engine/core/math.js";

/**
 * @param {import("../engine/profile.js").TaxProfile} base
 * @param {string} taxpayerType
 */
export function profileForTaxpayerSlice(base, taxpayerType) {
  return setField(base, "activity.taxpayerType", taxpayerType, { source: "orchestration", confidence: "ESTIMATE" });
}

/**
 * @param {{ source: string, label: string, profile: any, factures?: any[], depenses?: any[], cashStart?: number, today?: string }} input
 */
export function buildFiscalSlice(input) {
  const today = input.today || new Date().toISOString().slice(0, 10);
  const dashboard = computeDashboard({
    factures: input.factures || [],
    depenses: input.depenses || [],
    cashStart: input.cashStart ?? 0,
    profile: input.profile,
    today,
  });
  const type = getValue(input.profile, "activity.taxpayerType", "salarie");
  const selfEmployed = type === "independant" || type === "profession_liberale";
  const net = computeNetDisponible(dashboard, { selfEmployedModule: selfEmployed });
  return {
    source: input.source,
    label: input.label,
    taxpayerType: type,
    dashboard,
    net,
    selfEmployed,
  };
}

/**
 * Synthèse globale indicative (somme des provisions annuelles par source — pas de fusion IPP).
 * @param {ReturnType<typeof buildFiscalSlice>[]} slices
 */
export function buildUnifiedFiscalSummary(slices) {
  if (!slices || slices.length < 2) return null;
  return {
    disclaimer:
      "Synthèse indicative : chaque volet est calculé séparément avec les moteurs existants. Ce total n’est pas une déclaration IPP consolidée — fais valider avec ton comptable.",
    rows: slices.map((s) => ({
      source: s.source,
      label: s.label,
      provisionAnnuelle: s.dashboard.result.analysis.annual.provision,
      confidence: s.dashboard.confidence?.status ?? "ESTIMATE",
    })),
    totalProvisionIndicative: round2(slices.reduce((sum, s) => sum + (s.dashboard.result.analysis.annual.provision || 0), 0)),
  };
}

/**
 * Orchestration UI Simplifié / mixte (sans modifier les moteurs fiscaux).
 * @param {{
 *   taxState: ReturnType<import("../engine/multiProfile/taxProfileState.js").buildTaxProfileState>,
 *   profilFiscal: any,
 *   depensesSalarie?: any[],
 *   facturesPro?: any[],
 *   depensesPro?: any[],
 *   caAccessoireAnnuelHt?: number,
 *   cashStart?: number,
 *   plan?: "essentiel"|"premium",
 *   today?: string,
 * }} input
 */
export function buildSimplifieFiscalWorkspace(input) {
  const today = input.today || new Date().toISOString().slice(0, 10);
  const primaryType = dashboardTaxpayerType(input.taxState);
  const slices = [];

  slices.push(
    buildFiscalSlice({
      source: "ipp_principale",
      label: input.taxState.primaryLabel || "Situation principale",
      profile: profileForTaxpayerSlice(input.profilFiscal, primaryType),
      factures: [],
      depenses: input.depensesSalarie || [],
      cashStart: input.cashStart ?? 0,
      today,
    })
  );

  if (input.taxState.modules.selfEmployedTax) {
    let factures = input.facturesPro || [];
    const ca = input.caAccessoireAnnuelHt || 0;
    if (factures.length === 0 && ca > 0) {
      factures = [{ id: "est-ca", ht: round2(ca / 12), tva: 21, statut: "payée", date: today, dataset: "estimate" }];
    }
    slices.push(
      buildFiscalSlice({
        source: "independant_accessoire",
        label: "Activité indépendante accessoire",
        profile: profileForTaxpayerSlice(input.profilFiscal, "independant"),
        factures,
        depenses: input.depensesPro || [],
        cashStart: 0,
        today,
      })
    );
  }

  const unified = buildUnifiedFiscalSummary(slices);
  const alertDashboard = slices.find((s) => s.selfEmployed)?.dashboard || slices[0].dashboard;
  const facturesAlert = input.facturesPro || [];
  const depensesAlert = [...(input.depensesSalarie || []), ...(input.depensesPro || [])];
  const alertes = buildJovataxAlerts({
    dashboardRun: alertDashboard,
    factures: facturesAlert,
    depenses: depensesAlert,
  });

  const primaryDashboard = slices[0].dashboard;
  const conseils = advise({
    dashboard: primaryDashboard,
    factures: facturesAlert,
    depenses: depensesAlert,
    profile: input.profilFiscal,
    plan: input.plan || "essentiel",
    today,
  });

  const netPrincipal = slices[0].net;

  return { slices, unified, alertes, conseils, primaryDashboard, netPrincipal };
}
