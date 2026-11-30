// @ts-check
import React, { useEffect, useState } from "react";
import { shouldShowWhatsNew, patchWhatsNewPrefs } from "../lib/whatsNew.js";
import { APP_VERSION } from "../lib/appVersion.js";

/**
 * What’s New non-bloquant (ops comptables restent accessibles derrière).
 */
export function WhatsNewModal({ preferences, changelog, onPersistPrefs, enabled = true }) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState(/** @type {any[]} */ ([]));

  useEffect(() => {
    if (!enabled) return;
    const result = shouldShowWhatsNew({ preferences, policyChangelog: changelog });
    if (result.show) {
      setEntries(result.entries || []);
      setOpen(true);
    }
  }, [enabled, preferences, changelog]);

  if (!open) return null;

  const dismiss = () => {
    setOpen(false);
    const next = patchWhatsNewPrefs(preferences || {}, { dismiss: true, markSeen: true });
    onPersistPrefs?.(next);
  };

  return (
    <div className="nt-whatsnew" role="dialog" aria-label="Nouveautés Jovatax">
      <div className="nt-whatsnew__card">
        <h2>Quoi de neuf</h2>
        <p className="nt-whatsnew__ver">Version {APP_VERSION}</p>
        <ul>
          {entries.map((e, i) => (
            <li key={i}>
              <span className="nt-whatsnew__type">{e.type === "feature" ? "Nouveau" : "Correctif"}</span>
              {e.text || e.title || String(e)}
            </li>
          ))}
        </ul>
        <button type="button" className="nt-btn nt-btn--primary" onClick={dismiss}>
          Compris
        </button>
      </div>
    </div>
  );
}
