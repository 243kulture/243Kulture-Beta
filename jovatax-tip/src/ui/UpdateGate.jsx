// @ts-check
import React, { useEffect, useState } from "react";
import { fetchAppVersionPolicy, updateChannelCopy } from "../lib/appVersion.js";

/**
 * Check version au boot. Force bloque ; soft continue (ops comptables OK).
 */
export function UpdateGate({ children }) {
  const [decision, setDecision] = useState(null);
  const [softDismissed, setSoftDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAppVersionPolicy().then((res) => {
      if (!cancelled) setDecision(res.decision);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!decision) return children;

  const copy = updateChannelCopy(decision);

  if (decision.action === "force") {
    return (
      <div className="nt-update-gate nt-update-gate--force" role="alertdialog" aria-modal="true">
        <div className="nt-update-gate__card">
          <h1>{copy.title}</h1>
          <p>{copy.body}</p>
          <p className="nt-update-gate__meta">
            Version app {decision.appVersion}
            {decision.policy ? ` · min ${decision.policy.min_supported_version} · courant ${decision.policy.current_version}` : ""}
            {decision.channel === "web" ? " · canal Web/PWA" : " · canal natif APK"}
          </p>
          <button
            type="button"
            className="nt-btn nt-btn--primary"
            onClick={() => {
              if (decision.channel === "web" && typeof location !== "undefined") {
                location.reload();
              }
            }}
          >
            {copy.cta}
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {children}
      {decision.action === "soft" && !softDismissed ? (
        <div className="nt-update-banner" role="status">
          <div>
            <strong>{copy.softTitle}</strong>
            <p>{copy.body}</p>
          </div>
          <button type="button" className="nt-btn" onClick={() => setSoftDismissed(true)}>
            {copy.cta}
          </button>
        </div>
      ) : null}
    </>
  );
}
