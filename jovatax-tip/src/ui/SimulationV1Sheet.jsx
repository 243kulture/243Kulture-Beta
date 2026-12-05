import React, { useMemo, useState } from "react";
import { formatSimulationSummary, runSimulationPreset, SIMULATION_PRESETS } from "./simulationV1Present.js";

function eurSigned(n) {
  const sign = n > 0 ? "+" : "";
  return `${sign}${Math.round(n).toLocaleString("fr-BE")} €`;
}

/**
 * @param {{ open: boolean, onClose: () => void, baseScenario: any }} props
 */
export function SimulationV1Sheet({ open, onClose, baseScenario }) {
  const [presetId, setPresetId] = useState("revenue");
  const result = useMemo(() => {
    if (!open || !baseScenario) return null;
    return runSimulationPreset(presetId, baseScenario);
  }, [open, baseScenario, presetId]);
  const summary = useMemo(() => formatSimulationSummary(result), [result]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/40 px-4">
      <div className="w-full max-w-lg rounded-2xl p-6 max-h-[90vh] overflow-auto" style={{ background: "#fff" }}>
        <h2 className="text-lg font-medium mb-2">Et si… (Premium)</h2>
        <p className="text-xs mb-4 opacity-70">Simulation déterministe — même moteurs que le dashboard, pas une déclaration.</p>
        <div className="flex flex-wrap gap-2 mb-4">
          {SIMULATION_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPresetId(p.id)}
              className="text-xs px-3 py-1.5 rounded-full"
              style={{ background: presetId === p.id ? "#1a1a1a" : "#f6f4ef", color: presetId === p.id ? "#fff" : "#1a1a1a" }}
            >
              {p.label}
            </button>
          ))}
        </div>
        {summary && (
          <div className="text-xs p-4 rounded-xl space-y-3" style={{ background: "#f6f4ef" }}>
            <div className="font-medium">
              {summary.scenarioALabel} → {summary.scenarioBLabel}
            </div>
            <ul className="space-y-1.5">
              {summary.rows.map((row) => (
                <li key={row.key} className="flex justify-between gap-3">
                  <span className="opacity-80">{row.label}</span>
                  <span className="nt-mono font-medium">{eurSigned(row.value)}</span>
                </li>
              ))}
            </ul>
            {summary.confidence && (
              <p className="opacity-70">Confiance moteur : {summary.confidence}</p>
            )}
            {summary.assumptions.length > 0 && (
              <ul className="opacity-70 list-disc pl-4 space-y-0.5">
                {summary.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <button type="button" className="mt-4 w-full py-3 rounded-xl text-sm" style={{ background: "#1a1a1a", color: "#fff" }} onClick={onClose}>
          Fermer
        </button>
      </div>
    </div>
  );
}
