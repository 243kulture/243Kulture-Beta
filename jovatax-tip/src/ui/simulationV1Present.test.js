import { describe, expect, it } from "vitest";
import { formatSimulationSummary, runSimulationPreset, SIMULATION_PRESETS } from "./simulationV1Present.js";

describe("Simulation V1 présentation", () => {
  const base = { revenue: 60000, expenses: 12000, taxpayerType: "independant" };

  it("expose les 3 scénarios Premium", () => {
    expect(SIMULATION_PRESETS.map((p) => p.id)).toEqual(["revenue", "expense", "laptop"]);
  });

  for (const id of ["revenue", "expense", "laptop"]) {
    it(`preset ${id} : moteur SimulationEngine avec impacts chiffrés`, () => {
      const result = runSimulationPreset(id, base);
      expect(result).toBeTruthy();
      expect(result.scenarioA).toBeTruthy();
      expect(result.scenarioB).toBeTruthy();
      expect(typeof result.taxImpact).toBe("number");
      expect(typeof result.cashImpact).toBe("number");
      expect(result.traceId).toBeTruthy();

      const summary = formatSimulationSummary(result);
      expect(summary?.rows).toHaveLength(4);
      expect(summary?.rows.every((r) => typeof r.value === "number")).toBe(true);
    });
  }

  it("hausse CA : impôt et TVA en hausse", () => {
    const result = runSimulationPreset("revenue", base);
    expect(result.vatImpact).toBeGreaterThan(0);
    expect(result.taxImpact).toBeGreaterThan(0);
  });
});
