import React from "react";
import { showInternalAuthHints } from "../legal/legalDevChrome.js";

/** Libellés mode bêta — bandeau discret pendant la PRIVATE BETA V0.1. */
export const BETA_PRODUCT_LABEL = "Jovatax Beta";
export const BETA_VERSION_HINT = "Version de test — certaines fonctions sont encore expérimentales.";

/**
 * Bandeau mode BETA discret + accès feedback testeur.
 * Version de test : visible testeurs. « Session absente » : hide-grey (chrome interne only).
 * @param {{
 *   onFeedback?: () => void,
 *   C?: Record<string, string>,
 *   persistence?: boolean,
 *   hasUser?: boolean,
 * }} props
 */
export function BetaModeBar({
  onFeedback,
  C = { ink: "#14161F", paper: "#ECEEF1", muted: "#6E7480", line: "#DCE0E6", alert: "#B42318" },
  persistence = true,
  hasUser = true,
}) {
  const offline = persistence === false;
  const sessionMissing = !offline && !hasUser;
  const showSessionHint = showInternalAuthHints() && sessionMissing;
  return (
    <div
      role="status"
      aria-label={BETA_PRODUCT_LABEL}
      className="w-full px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] leading-snug nt-safe-top"
      style={{
        background: C.paper,
        color: C.muted,
        borderBottom: `1px solid ${C.line}`,
      }}
      data-testid="beta-mode-bar"
    >
      <div className="min-w-0">
        <span className="font-medium tracking-wide" style={{ color: C.ink }}>
          {BETA_PRODUCT_LABEL}
        </span>
        <span className="ml-2 hidden sm:inline">{BETA_VERSION_HINT}</span>
        <span className="ml-2 sm:hidden">Version de test</span>
        {offline && (
          <span className="ml-2 font-medium" style={{ color: C.ink }} data-testid="beta-offline-banner">
            · Hors-ligne
          </span>
        )}
        {showSessionHint && (
          <span className="ml-2 font-medium" style={{ color: C.alert || C.ink }} data-testid="beta-no-session-banner">
            · Session absente
          </span>
        )}
      </div>
      {onFeedback && (
        <button
          type="button"
          onClick={onFeedback}
          className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium"
          style={{ background: "transparent", color: C.ink, border: `1px solid ${C.line}` }}
          data-testid="beta-feedback-open"
          title={offline ? "Feedback local (serveur hors-ligne)" : undefined}
        >
          Feedback{offline ? " (local)" : ""}
        </button>
      )}
    </div>
  );
}
