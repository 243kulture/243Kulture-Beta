// @ts-check
import React, { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_AUTOMATION_PREFS,
  disableAutomation,
  listAutomationRuns,
  loadAutomationPrefs,
  runDailyAutomation,
  saveAutomationPrefs,
} from "../automation/runner.js";
import { EMAIL_SEND_PROVIDER_CONFIGURED, BANK_INTEGRATION_CONFIGURED } from "../billing/paymentReminders.js";

const C = { ink: "#14161F", muted: "#6E7480", line: "#DCE0E6", paper: "#ECEEF1", surface: "#FFFFFF", alert: "#B33A2B" };

/**
 * Remplace le placeholder Banque : automation honnête + prefs + historique.
 * @param {{
 *   plan: string,
 *   userId?: string | null,
 *   factures?: any[],
 *   depenses?: any[],
 *   dashboardRun?: any,
 *   onFacturesUpdate?: (f: any[]) => void,
 *   onUpgrade?: () => void,
 * }} props
 */
export function AutomationPanel({
  plan,
  userId,
  factures = [],
  depenses = [],
  dashboardRun,
  onFacturesUpdate,
}) {
  const [prefs, setPrefs] = useState(DEFAULT_AUTOMATION_PREFS);
  const [runs, setRuns] = useState(/** @type {any[]} */ ([]));
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState(/** @type {any} */ (null));
  const [msg, setMsg] = useState(/** @type {string | null} */ (null));

  const refresh = useCallback(async () => {
    if (!userId) return;
    const p = await loadAutomationPrefs(userId);
    setPrefs(p.prefs);
    const r = await listAutomationRuns(userId);
    setRuns(r.runs || []);
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const toggle = async (key) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    if (userId) await saveAutomationPrefs(userId, next);
  };

  const runNow = async () => {
    setBusy(true);
    setMsg(null);
    const result = await runDailyAutomation({
      userId: userId || undefined,
      plan,
      prefs,
      factures,
      depenses,
      dashboardRun,
      persist: !!userId,
    });
    setLast(result);
    if (result.factures && onFacturesUpdate) onFacturesUpdate(result.factures);
    setMsg(result.message || result.status);
    setBusy(false);
    await refresh();
  };

  const onDisable = async () => {
    if (!userId) {
      setPrefs({ ...prefs, enabled: false });
      return;
    }
    await disableAutomation(userId);
    setMsg("Automation désactivée.");
    await refresh();
  };

  return (
    <div>
      <h2 className="text-lg font-medium mb-1" style={{ color: C.ink }}>
        Automatisation
      </h2>
      <p className="text-xs mb-4" style={{ color: C.muted }}>
        Overdue, alertes fiscales, relances préparées. Banque PSD2 :{" "}
        {BANK_INTEGRATION_CONFIGURED() ? "connectée" : "ABSENT — aucun paiement inventé"}. E-mail :{" "}
        {EMAIL_SEND_PROVIDER_CONFIGURED() ? "prêt" : "BLOCKED sans provider"}.
      </p>

      <div className="rounded-2xl p-4 mb-4 space-y-2" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
        {(
          [
            ["enabled", "Automation activée"],
            ["overdue_detection", "Détection retards (échéances)"],
            ["fiscal_deadline_alerts", "Échéances fiscales"],
            ["missing_docs_alerts", "Justificatifs manquants"],
            ["anomaly_scan", "Anomalies / réserves"],
            ["payment_reminders", "Préparer relances (Pro+ ; envoi si provider)"],
          ]
        ).map(([key, label]) => (
          <label key={key} className="flex items-center justify-between text-sm gap-3">
            <span style={{ color: C.ink }}>{label}</span>
            <input type="checkbox" checked={!!prefs[key]} onChange={() => void toggle(key)} />
          </label>
        ))}
        <div className="flex gap-2 pt-2">
          <button
            type="button"
            disabled={busy || !prefs.enabled}
            onClick={() => void runNow()}
            className="text-xs font-medium rounded-full px-3 py-1.5 disabled:opacity-50"
            style={{ background: C.ink, color: "#fff" }}
          >
            {busy ? "…" : "Lancer un cycle"}
          </button>
          <button type="button" onClick={() => void onDisable()} className="text-xs rounded-full px-3 py-1.5" style={{ background: C.paper, color: C.ink }}>
            Tout désactiver
          </button>
        </div>
      </div>

      {msg && (
        <p className="text-xs mb-3" style={{ color: C.muted }} role="status">
          {msg}
        </p>
      )}

      {last?.steps && (
        <div className="rounded-2xl p-3 mb-4 text-xs" style={{ background: C.paper }}>
          <div className="font-medium mb-1">Dernier cycle · {last.status}</div>
          <ul className="space-y-1">
            {last.steps.map((s, i) => (
              <li key={i}>
                {s.kind} · {s.status}
                {s.message ? ` — ${s.message}` : ""}
                {s.honesty ? ` [${s.honesty}]` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
        Historique
      </div>
      {!runs.length ? (
        <p className="text-xs" style={{ color: C.muted }}>
          Aucun run enregistré.
        </p>
      ) : (
        <ul className="space-y-1">
          {runs.slice(0, 12).map((r) => (
            <li key={r.id} className="text-xs" style={{ color: C.muted }}>
              {r.created_at?.slice(0, 19)} · {r.kind} · {r.status}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
