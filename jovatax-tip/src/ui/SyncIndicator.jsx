// @ts-check
import React from "react";
import { useSyncStatus } from "../hooks/useSyncStatus.js";

const LABELS = {
  idle: null,
  saving: "Enregistrement…",
  saved: "Synchronisé",
  error: "Sync interrompue — nouvelle tentative",
  offline: "Hors ligne — reprise à la reconnexion",
  reconnecting: "Reconnexion…",
};

/**
 * Indicateur discret — jamais « Enregistré » avant confirm serveur (phase saved).
 */
export function SyncIndicator({ className = "" }) {
  const status = useSyncStatus();
  const label = LABELS[status.phase] || null;
  if (!label) return null;
  const tone =
    status.phase === "error"
      ? "nt-sync--error"
      : status.phase === "offline"
        ? "nt-sync--offline"
        : status.phase === "saving" || status.phase === "reconnecting"
          ? "nt-sync--busy"
          : "nt-sync--ok";
  return (
    <div className={`nt-sync ${tone} ${className}`.trim()} role="status" aria-live="polite" data-sync-phase={status.phase}>
      {label}
    </div>
  );
}
