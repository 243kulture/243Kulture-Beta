import React from "react";

/**
 * @param {{ flags?: Array<{ code: string, severity: string, message: string }>, title?: string }} props
 */
export function CheckFlagsPanel({ flags, title = "Jovatax Check" }) {
  if (!flags?.length) return null;
  return (
    <div className="rounded-xl p-4 mb-4 text-xs" style={{ background: "#fff8e1", border: "1px solid #e8e4dc" }}>
      <div className="font-medium mb-2">{title}</div>
      <ul className="space-y-1.5">
        {flags.map((f, i) => (
          <li key={`${f.code}-${i}`} style={{ color: f.severity === "warning" ? "#b42318" : "#3d3d3d" }}>
            <span className="opacity-70">[{f.code}]</span> {f.message}
          </li>
        ))}
      </ul>
      <p className="mt-2 opacity-70">Le document reste enregistrable — vérifie les points ci-dessus.</p>
    </div>
  );
}
