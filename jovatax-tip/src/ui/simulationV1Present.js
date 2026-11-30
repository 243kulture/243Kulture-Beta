// @ts-check
import { simulate, simulatePurchase } from "../engine/simulationEngine.js";

export const SIMULATION_PRESETS = [
  { id: "revenue", label: "Hausse du chiffre d'affaires" },
  { id: "expense", label: "Hausse des charges" },
  { id: "laptop", label: "Achat ordinateur 1 500 €" },
];

/**
 * Exécute un preset « Et si… » via SimulationEngine (déterministe).
 * @param {string} presetId
 * @param {Record<string, unknown>} [baseScenario]
 */
export function runSimulationPreset(presetId, baseScenario = {}) {
  const base = { revenue: 60000, expenses: 12000, taxpayerType: "independant", ...baseScenario };
  if (presetId === "laptop") {
    return simulatePurchase(base, { description: "ordinateur", amount: 1500, label: "Avec ordinateur" });
  }
  if (presetId === "revenue") {
    const alt = { ...base, revenue: base.revenue * 1.2, label: "CA +20 %" };
    return simulate({ ...base, label: "Situation actuelle" }, alt);
  }
  if (presetId === "expense") {
    const alt = { ...base, expenses: base.expenses * 1.15, label: "Charges +15 %" };
    return simulate({ ...base, label: "Situation actuelle" }, alt);
  }
  return null;
}

/**
 * Résumé lisible pour l'UI (pas de JSON brut).
 * @param {ReturnType<typeof simulate> | null} result
 */
export function formatSimulationSummary(result) {
  if (!result?.scenarioA || !result?.scenarioB) return null;
  return {
    scenarioALabel: result.scenarioA.label || "Situation actuelle",
    scenarioBLabel: result.scenarioB.label || "Scénario",
    rows: [
      { key: "cash", label: "Trésorerie (Δ annuelle)", value: result.cashImpact },
      { key: "tax", label: "Impôt + cotisations (Δ)", value: result.taxImpact },
      { key: "vat", label: "Solde TVA (Δ)", value: result.vatImpact },
      { key: "accounting", label: "Résultat comptable (Δ)", value: result.accountingImpact },
    ],
    confidence: result.confidence?.status,
    assumptions: result.assumptions?.slice(0, 3) || [],
  };
}
