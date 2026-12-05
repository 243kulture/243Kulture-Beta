import React from "react";

/**
 * P0 — Affiche une écriture proposée (brouillon), jamais « comptabilisée ».
 * Montants / lignes = draft.result (même engineRunId) — pas de recalcul ad hoc.
 *
 * @param {{
 *   draft: {
 *     result?: {
 *       status?: string,
 *       engineRunId?: string,
 *       lines?: Array<{ account?: string, debit?: number, credit?: number }>,
 *       boundAmounts?: Array<{ key?: string, value?: number, engineRunId?: string }>,
 *       ledgerPersisted?: boolean,
 *       postingId?: any,
 *       confirmRequired?: boolean,
 *     },
 *     presentedGates?: Array<{
 *       id: string,
 *       pass: boolean,
 *       severity: string,
 *       userMessage: string,
 *       code?: string,
 *     }>,
 *     accept?: { ok: boolean, reason?: string|null },
 *   } | null,
 *   eur: (n: number) => string,
 *   colors: Record<string, string>,
 * }} props
 */
export function DraftProposalPanel({ draft, eur, colors: C }) {
  if (!draft?.result) return null;
  const r = draft.result;
  const gates = draft.presentedGates || [];
  const lines = r.lines || [];
  const amounts = r.boundAmounts || [];

  const severityColor = (sev, pass) => {
    if (pass && sev !== "info") return C.mine || "#16A34A";
    if (sev === "block") return C.alert || "#b42318";
    if (sev === "warning") return C.marker || "#B45309";
    return C.muted || "#64748B";
  };

  return (
    <div
      className="rounded-2xl p-4 mb-4"
      style={{ background: C.surface || "#fff", border: `1px solid ${C.line || "#E2E8F0"}` }}
      data-testid="draft-proposal-panel"
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <div className="nt-eyebrow" style={{ color: C.muted }}>
            Écriture proposée
          </div>
          <div className="text-sm font-medium mt-0.5" style={{ color: C.ink }}>
            Ton brouillon — non comptabilisé
          </div>
        </div>
        <span
          className="text-[10px] uppercase tracking-wide font-semibold px-2 py-1 rounded-md shrink-0"
          style={{ background: C.brandSoft || "#E6EFEC", color: C.brand || "#123B32" }}
          data-testid="draft-status-badge"
        >
          BROUILLON
        </span>
      </div>

      <div className="text-[11px] mb-3" style={{ color: C.muted }}>
        Statut {r.status || "DRAFT"}
        {r.engineRunId ? ` · run ${String(r.engineRunId).slice(0, 12)}` : ""}
        {" · "}non posté
        {r.ledgerPersisted ? " · ⚠ ledger" : ""}
        {r.postingId != null ? " · ⚠ postingId" : ""}
      </div>

      {amounts.length > 0 && (
        <div className="flex flex-wrap gap-3 mb-3 text-xs nt-mono" style={{ color: C.ink }}>
          {amounts.map((a) => (
            <div key={`${a.engineRunId}-${a.key}`}>
              <span style={{ color: C.muted }}>{String(a.key).toUpperCase()}</span>{" "}
              {eur(Number(a.value) || 0)}
            </div>
          ))}
        </div>
      )}

      {lines.length > 0 && (
        <div className="mb-3">
          <div className="text-xs font-medium mb-1.5" style={{ color: C.ink }}>
            Lignes
          </div>
          <ul className="space-y-1">
            {lines.map((l, i) => (
              <li
                key={`${l.account}-${i}`}
                className="flex justify-between gap-2 text-xs nt-mono"
                style={{ color: C.l1 || C.ink }}
              >
                <span>{l.account || "?"}</span>
                <span>
                  {Number(l.debit) > 0 ? `D ${eur(l.debit)}` : ""}
                  {Number(l.credit) > 0 ? `C ${eur(l.credit)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-1">
        <div className="text-xs font-medium mb-1.5" style={{ color: C.ink }}>
          Contrôles G1–G10
        </div>
        <ul className="space-y-1.5">
          {gates.map((g) => (
            <li key={g.id} className="flex items-start gap-2 text-xs" style={{ color: severityColor(g.severity, g.pass) }}>
              <span className="font-medium shrink-0 w-8">{g.pass ? "✓" : "✗"} {g.id}</span>
              <span>
                {g.pass && g.id !== "G9" ? "OK" : g.userMessage}
                {!g.pass && g.severity === "block" ? " · bloque l’acceptation" : ""}
                {!g.pass && g.severity === "warning" ? " · avertissement" : ""}
                {g.id === "G9" ? " · info" : ""}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {r.confirmRequired !== false && (
        <div className="text-[11px] mt-3" style={{ color: C.muted }}>
          Confirmation humaine requise — aucune écriture définitive en P0.
        </div>
      )}
    </div>
  );
}

/**
 * File « À vérifier » dérivée des drafts / flags (pas de queue SQL).
 * @param {{
 *   depenses: Array<{
 *     id: string,
 *     marchand?: string,
 *     date?: string,
 *     ttc?: number,
 *     draftJournal?: { gateResults?: Array<{ id: string, pass?: boolean }>, status?: string },
 *     draftException?: boolean,
 *   }>,
 *   jour: (d: string) => string,
 *   eur: (n: number) => string,
 *   colors: Record<string, string>,
 * }} props
 */
export function DepensesExceptionsQueue({ depenses, jour, eur, colors: C }) {
  const items = (depenses || []).filter(
    (d) =>
      d.draftException === true ||
      (d.draftJournal?.gateResults || []).some((g) => !g.pass && g.id !== "G9")
  );
  if (!items.length) return null;
  return (
    <div className="mb-5" data-testid="depenses-exceptions">
      <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
        À vérifier
      </div>
      <div className="divide-y" style={{ borderColor: "rgba(20,22,31,0.06)" }}>
        {items.map((d) => (
          <div key={d.id} className="py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-medium truncate text-sm" style={{ color: C.ink }}>
                {d.marchand}
              </div>
              <div className="text-xs mt-0.5" style={{ color: C.alert || "#b42318" }}>
                {jour(d.date)} · brouillon avec exception
              </div>
            </div>
            <div className="nt-mono shrink-0 text-sm" style={{ color: C.ink }}>
              {eur(d.ttc)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
