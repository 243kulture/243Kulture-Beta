// @ts-check
import React, { useEffect, useMemo, useState } from "react";
import { catalogCanUse, normalizePlan } from "../billing/planCatalog.js";
import { generateUserReports, triggerDownload, persistReportMetadata } from "../billing/reports.js";
import {
  prepareDelegationGrant,
  activateDelegationGrant,
  revokeDelegationGrant,
  refreshGrantStatus,
  canAutoExecute,
  journalEntry,
  attemptSilentRenew,
  createDelegationOnServer,
  revokeDelegationOnServer,
  fetchActiveDelegation,
  logDelegationActionOnServer,
  grantFromServerRow,
} from "../billing/delegation.js";
import { preparePaymentReminder, detectPaymentStatus, recordPaymentReminderOnServer } from "../billing/paymentReminders.js";

/**
 * Outils Pro+ / Standard Plus — rapports, délégation, relances (honnêtes).
 * Délégation / relances / métadonnées rapports : RPC serveur quand persistance.
 */
export function ProPlusTools({
  plan,
  userId = "local",
  persistence = false,
  factures = [],
  depenses = [],
  Carte,
  C,
  onToast,
}) {
  const [grant, setGrant] = useState(null);
  const [journal, setJournal] = useState([]);
  const [preview, setPreview] = useState(null);
  const p = normalizePlan(plan);
  const canReports = catalogCanUse(p, "reports_basic");
  const canDelegate = catalogCanUse(p, "delegation");
  const canRemind = catalogCanUse(p, "payment_reminders");
  const useServer = !!persistence && !!userId && userId !== "local";

  useEffect(() => {
    if (!useServer || !canDelegate) return;
    let cancelled = false;
    fetchActiveDelegation()
      .then((row) => {
        if (cancelled) return;
        const g = grantFromServerRow(row);
        if (g) setGrant(g);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [useServer, canDelegate]);

  const active = useMemo(() => refreshGrantStatus(grant), [grant]);

  if (!canReports && !canDelegate && !canRemind) return null;

  const pushJournal = (entry) => {
    setJournal((j) => [...j, entry]);
  };

  const downloadReports = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const from = `${today.slice(0, 4)}-01-01`;
    const rep = generateUserReports({
      plan: p,
      period: { from, to: today },
      factures,
      depenses,
    });
    if (!rep.ok) {
      onToast?.(rep.message || rep.reason || "Rapport indisponible");
      return;
    }
    if (rep.excel?.ok) triggerDownload(rep.excel.filename, rep.excel.content, rep.excel.mime);
    if (rep.pdf?.ok && catalogCanUse(p, "reports_excel_pdf")) {
      triggerDownload(rep.pdf.filename, rep.pdf.content, rep.pdf.mime);
    }
    if (useServer && rep.meta) {
      const meta = await persistReportMetadata({
        userId,
        plan: p,
        meta: rep.meta,
        format: catalogCanUse(p, "reports_excel_pdf") ? "both" : "csv",
      });
      if (!meta.ok) {
        onToast?.("Rapport téléchargé — métadonnées serveur non enregistrées");
        return;
      }
    }
    onToast?.("Rapport généré (données user — pas une déclaration officielle)");
  };

  const startDelegationPreview = () => {
    const prep = prepareDelegationGrant({
      userId,
      plan: p,
      durationMinutes: 60,
      taskCategories: ["analyze_dossier", "propose_reminders", "draft_reports"],
    });
    if (!prep.ok) {
      onToast?.(prep.message || prep.reason);
      return;
    }
    setPreview(prep.preview);
    onToast?.("Confirme chaque point avant activation (durée, catégories, limites…)");
  };

  const confirmDelegation = async () => {
    const r = activateDelegationGrant(preview, {
      termsAcknowledged: true,
      confirmDuration: true,
      confirmCategories: true,
      confirmDataAccess: true,
      confirmAutoActions: true,
      confirmStillNeedConfirm: true,
      confirmFinancialLimits: true,
      confirmRevoke: true,
    });
    if (!r.ok) {
      onToast?.(r.message || r.reason);
      return;
    }
    let finalGrant = r.grant;
    if (useServer) {
      const server = await createDelegationOnServer({
        ...r.grant.consent,
        termsAcknowledged: true,
      });
      if (!server.ok) {
        onToast?.(server.reason || "Échec création délégation serveur");
        return;
      }
      finalGrant = grantFromServerRow(server.grant) || r.grant;
      await logDelegationActionOnServer({
        grantId: finalGrant.id,
        actionKind: "delegation_activated",
        before: null,
        after: { expiresAt: finalGrant.expiresAt },
        status: "confirmed",
        note: "Consentement enregistré (brouillon juridique — revue avocat HUMAN)",
      });
    }
    setGrant(finalGrant);
    setPreview(null);
    pushJournal(
      journalEntry({
        grantId: finalGrant.id,
        actionKind: "delegation_activated",
        before: null,
        after: { expiresAt: finalGrant.expiresAt },
        status: "confirmed",
        note: useServer
          ? "Consentement serveur + journal"
          : "Consentement local (mode démo — revue avocat HUMAN)",
      })
    );
    onToast?.(`Délégation active jusqu'à ${new Date(finalGrant.expiresAt).toLocaleString("fr-BE")}`);
  };

  const revoke = async () => {
    if (!grant) return;
    let next = revokeDelegationGrant(grant);
    if (useServer && grant.id && !String(grant.id).startsWith("dlg-")) {
      const server = await revokeDelegationOnServer(grant.id);
      if (!server.ok) {
        onToast?.(server.reason || "Révocation serveur échouée");
        return;
      }
      next = grantFromServerRow(server.grant) || next;
      await logDelegationActionOnServer({
        grantId: next.id,
        actionKind: "delegation_revoked",
        before: { status: "active" },
        after: { status: "revoked" },
        status: "executed",
        note: "Révocation immédiate — nouvelles actions stoppées",
      });
    }
    setGrant(next);
    pushJournal(
      journalEntry({
        grantId: next.id,
        actionKind: "delegation_revoked",
        before: { status: "active" },
        after: { status: "revoked" },
        status: "executed",
        note: "Révocation immédiate — nouvelles actions stoppées",
      })
    );
    onToast?.("Délégation révoquée");
  };

  const tryAuto = async (kind) => {
    const gate = canAutoExecute(active, kind, { category: "analyze_dossier" });
    const entry = journalEntry({
      grantId: active?.id || "none",
      actionKind: kind,
      before: {},
      after: gate,
      status: gate.allowed ? "executed" : "blocked",
      note: gate.reason,
    });
    pushJournal(entry);
    if (useServer && active?.id && !String(active.id).startsWith("dlg-")) {
      await logDelegationActionOnServer({
        grantId: active.id,
        actionKind: kind,
        before: {},
        after: gate,
        status: gate.allowed ? "executed" : "blocked",
        note: gate.reason,
      });
    }
    onToast?.(gate.allowed ? `Auto OK: ${kind}` : `Confirm requis: ${kind} (${gate.reason})`);
  };

  const remindFirst = async () => {
    const inv = factures[0];
    if (!inv) {
      onToast?.("Aucune facture");
      return;
    }
    const r = preparePaymentReminder({
      plan: p,
      invoiceId: inv.id,
      clientEmail: inv.clientEmail || inv.email,
      previousReminders: [],
    });
    if (useServer) {
      const server = await recordPaymentReminderOnServer({
        invoiceId: String(inv.id),
        clientEmail: inv.clientEmail || inv.email || null,
      });
      onToast?.(server.message || server.reason || r.message || r.status);
      return;
    }
    onToast?.(r.message || r.status);
  };

  const trackFirst = () => {
    const inv = factures[0];
    if (!inv) {
      onToast?.("Aucune facture");
      return;
    }
    const r = detectPaymentStatus({
      plan: p,
      invoiceId: inv.id,
      jovataxPayments: [],
      bankTransactions: null,
    });
    onToast?.(r.detail || r.status);
  };

  return (
    <div className="space-y-3 mb-4">
      {canReports && (
        <Carte className="p-4">
          <div className="font-medium" style={{ color: C.ink }}>
            Rapports Excel / PDF
          </div>
          <p className="text-xs mt-1" style={{ color: C.muted }}>
            Période, sources et limites inclus — pas une déclaration officielle.
            {useServer ? " Métadonnées enregistrées (storage_path null tant que bucket upload absent)." : ""}
          </p>
          <button
            type="button"
            className="nt-action mt-3 rounded-xl px-3.5 py-2 text-sm font-medium"
            style={{ background: C.ink, color: "#fff" }}
            onClick={() => void downloadReports()}
          >
            Télécharger le rapport
          </button>
        </Carte>
      )}

      {canRemind && (
        <Carte className="p-4">
          <div className="font-medium" style={{ color: C.ink }}>
            Relances & suivi paiements (Pro+)
          </div>
          <p className="text-xs mt-1" style={{ color: C.muted }}>
            Sans provider e-mail / banque : statut BLOCKED honnête — jamais de faux « paiement reçu ».
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" className="rounded-xl px-3 py-2 text-sm" style={{ border: `1px solid ${C.line}` }} onClick={() => void remindFirst()}>
              Préparer relance
            </button>
            <button type="button" className="rounded-xl px-3 py-2 text-sm" style={{ border: `1px solid ${C.line}` }} onClick={trackFirst}>
              Détecter paiement
            </button>
          </div>
        </Carte>
      )}

      {canDelegate && (
        <Carte className="p-4">
          <div className="font-medium" style={{ color: C.ink }}>
            Délégation 1 h (Pro+)
          </div>
          <p className="text-xs mt-1" style={{ color: C.muted }}>
            Confirm explicite durée / catégories / données / auto-actions / confirm restantes / limites / révocation. Pas de
            renouvellement silencieux. Textes juridiques = brouillon avocat.
            {useServer ? " Journal serveur actif." : " Mode local (démo)."}
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            {!active || active.status !== "active" ? (
              <>
                <button type="button" className="rounded-xl px-3 py-2 text-sm" style={{ border: `1px solid ${C.line}` }} onClick={startDelegationPreview}>
                  Préparer
                </button>
                {preview && (
                  <button
                    type="button"
                    className="rounded-xl px-3 py-2 text-sm font-medium"
                    style={{ background: C.ink, color: "#fff" }}
                    onClick={() => void confirmDelegation()}
                  >
                    Confirmer & activer
                  </button>
                )}
              </>
            ) : (
              <>
                <button type="button" className="rounded-xl px-3 py-2 text-sm" style={{ border: `1px solid ${C.line}` }} onClick={() => void tryAuto("analyze_dossier")}>
                  Auto analyse
                </button>
                <button type="button" className="rounded-xl px-3 py-2 text-sm" style={{ border: `1px solid ${C.line}` }} onClick={() => void tryAuto("start_payment")}>
                  Tester paiement (doit confirmer)
                </button>
                <button
                  type="button"
                  className="rounded-xl px-3 py-2 text-sm"
                  style={{ border: `1px solid ${C.alert || C.line}`, color: C.alert }}
                  onClick={() => void revoke()}
                >
                  Révoquer
                </button>
                <button
                  type="button"
                  className="rounded-xl px-3 py-2 text-sm"
                  style={{ border: `1px solid ${C.line}` }}
                  onClick={() => onToast?.(attemptSilentRenew(active).message)}
                >
                  Renouveler (doit échouer)
                </button>
              </>
            )}
          </div>
          {active?.status === "active" && (
            <p className="text-xs mt-2" style={{ color: C.muted }}>
              Active jusqu&apos;à {new Date(active.expiresAt).toLocaleString("fr-BE")}
            </p>
          )}
          {journal.length > 0 && (
            <ul className="mt-2 text-xs space-y-1" style={{ color: C.muted }}>
              {journal.slice(-5).map((e) => (
                <li key={e.id}>
                  {e.actionKind} · {e.status} · {e.note}
                </li>
              ))}
            </ul>
          )}
        </Carte>
      )}
    </div>
  );
}
