import React, { useEffect, useState } from "react";
import {
  APP_THEME_IDS,
  BRAND_SITE_PALETTE,
  DEFAULT_APP_THEME,
  themeBlurb,
  themeLabel,
} from "./appTheme.js";

/**
 * Choix thème green | white — premier pick ou Paramètres.
 * @param {{
 *   open: boolean,
 *   mode?: "first" | "settings",
 *   value: "green" | "white" | null,
 *   onSelect: (id: "green" | "white") => void,
 *   onClose?: () => void,
 * }} props
 */
export function ThemePicker({ open, mode = "settings", value, onSelect, onClose }) {
  const first = mode === "first";
  const [draft, setDraft] = useState(value || DEFAULT_APP_THEME);

  useEffect(() => {
    if (open) setDraft(value || DEFAULT_APP_THEME);
  }, [open, value]);

  if (!open) return null;
  const selected = draft || DEFAULT_APP_THEME;

  const pick = (id) => {
    setDraft(id);
    if (!first) onSelect(id);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center" data-testid="theme-picker">
      {!first && (
        <button type="button" className="absolute inset-0 bg-black/40" aria-label="Fermer" onClick={onClose} />
      )}
      {first && <div className="absolute inset-0 bg-black/50" aria-hidden />}
      <div
        className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl md:rounded-2xl p-5 nt-sheet nt-safe-bottom"
        style={{
          background: selected === "green" ? BRAND_SITE_PALETTE.brand : "#FFFFFF",
          border: `1px solid ${selected === "green" ? "rgba(244,183,64,0.28)" : "#E2E8F0"}`,
          color: selected === "green" ? BRAND_SITE_PALETTE.inkLight : "#1F2937",
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="jt-theme-picker-title"
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <p className="nt-eyebrow mb-1" style={{ color: BRAND_SITE_PALETTE.gold }}>
              Apparence
            </p>
            <h2 id="jt-theme-picker-title" className="nt-display text-xl leading-tight">
              {first ? "Choisis ton thème Jovatax" : "Thème de l’app"}
            </h2>
            <p className="text-sm mt-1.5 opacity-85">
              {first
                ? "Une fois — tu pourras le changer plus tard dans Paramètres. Mobile, tablette et ordinateur."
                : "Vert profond + or (marque) ou fond blanc. Le choix est mémorisé sur cet appareil."}
            </p>
          </div>
          {!first && onClose && (
            <button type="button" onClick={onClose} className="text-sm underline shrink-0 opacity-80">
              Fermer
            </button>
          )}
        </div>

        <div className="grid gap-3 mt-4" role="radiogroup" aria-label="Thème">
          {APP_THEME_IDS.map((id) => {
            const active = selected === id;
            const isGreen = id === "green";
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`theme-option-${id}`}
                onClick={() => pick(id)}
                className="text-left rounded-2xl p-4 transition-transform nt-confirm-pulse"
                style={{
                  background: isGreen ? BRAND_SITE_PALETTE.deep : "#F8FAFC",
                  color: isGreen ? BRAND_SITE_PALETTE.inkLight : "#1F2937",
                  border: active
                    ? `2px solid ${BRAND_SITE_PALETTE.gold}`
                    : `1px solid ${isGreen ? "rgba(244,183,64,0.2)" : "#E2E8F0"}`,
                  boxShadow: active ? `0 0 0 1px ${BRAND_SITE_PALETTE.gold}` : "none",
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span
                    className="nt-display text-lg"
                    style={{ color: isGreen ? BRAND_SITE_PALETTE.gold : BRAND_SITE_PALETTE.brand }}
                  >
                    {themeLabel(id)}
                  </span>
                  {id === DEFAULT_APP_THEME && (
                    <span
                      className="text-[10px] uppercase tracking-wider font-semibold"
                      style={{ color: BRAND_SITE_PALETTE.gold }}
                    >
                      Marque
                    </span>
                  )}
                </div>
                <p className="text-sm opacity-90">{themeBlurb(id)}</p>
                <div className="flex gap-1.5 mt-3" aria-hidden>
                  <span
                    className="h-3 w-8 rounded-sm"
                    style={{
                      background: isGreen ? BRAND_SITE_PALETTE.deep : "#F8FAFC",
                      border: "1px solid rgba(0,0,0,0.12)",
                    }}
                  />
                  <span className="h-3 w-8 rounded-sm" style={{ background: BRAND_SITE_PALETTE.brand }} />
                  <span className="h-3 w-8 rounded-sm" style={{ background: BRAND_SITE_PALETTE.gold }} />
                </div>
              </button>
            );
          })}
        </div>

        {first && (
          <button
            type="button"
            data-testid="theme-first-confirm"
            className="mt-5 w-full rounded-xl py-3.5 text-sm font-semibold nt-action"
            style={{ background: BRAND_SITE_PALETTE.gold, color: BRAND_SITE_PALETTE.deep }}
            onClick={() => onSelect(selected)}
          >
            Continuer avec {themeLabel(selected)}
          </button>
        )}
      </div>
    </div>
  );
}
