// @ts-check
import React, { useCallback, useEffect, useState } from "react";
import { catalogCanUse } from "../billing/planCatalog.js";
import {
  inviteAccountant,
  revokeAccountantGrant,
  updateAccountantShare,
  listClientGrants,
  listAccessLog,
  normalizeScopes,
  DEFAULT_SCOPES,
  DEFAULT_PERMISSIONS,
} from "./grants.js";
import { EMPTY_COPY } from "../ui/uxHelpers.js";

const C = {
  ink: "#14161F",
  muted: "#6E7480",
  line: "#DCE0E6",
  paper: "#ECEEF1",
  surface: "#FFFFFF",
  alert: "#B33A2B",
  ok: "#1F6B4A",
};

/**
 * Espace client — invite sécurisée, scopes, revoke, journal.
 * Pro+ required ; jamais auto-share.
 * @param {{ plan: string, userId?: string | null, onUpgrade?: () => void }} props
 */
export function EspaceComptableClient({ plan, userId, onUpgrade }) {
  const allowed = catalogCanUse(plan, "accountant_exchange");
  const [grants, setGrants] = useState(/** @type {any[]} */ ([]));
  const [email, setEmail] = useState("");
  const [scopes, setScopes] = useState({ ...DEFAULT_SCOPES, invoices: true, expenses: true });
  const [perms, setPerms] = useState({ ...DEFAULT_PERMISSIONS, comment: true });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(/** @type {string | null} */ (null));
  const [inviteToken, setInviteToken] = useState(/** @type {string | null} */ (null));
  const [logGrantId, setLogGrantId] = useState(/** @type {string | null} */ (null));
  const [logEntries, setLogEntries] = useState(/** @type {any[]} */ ([]));
  const [error, setError] = useState(/** @type {string | null} */ (null));

  const refresh = useCallback(async () => {
    if (!userId) return;
    const res = await listClientGrants(userId);
    if (res.status === "OK") setGrants(res.grants);
    else if (res.reason) setError(res.reason);
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!allowed) {
    return (
      <div>
        <h2 className="text-lg font-medium mb-2" style={{ color: C.ink }}>
          Comptable
        </h2>
        <div className="rounded-2xl p-4" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
          <div className="font-medium text-sm" style={{ color: C.ink }}>
            Espace comptable sécurisé — Pro+
          </div>
          <p className="text-xs mt-2" style={{ color: C.muted }}>
            Invite, partage sélectif, permissions et révocation immédiate. Pro+ n&apos;active pas le partage
            automatiquement : tu choisis ce que ton comptable voit.
          </p>
          {onUpgrade && (
            <button
              type="button"
              onClick={onUpgrade}
              className="mt-3 text-xs font-medium rounded-full px-3 py-1.5"
              style={{ background: C.ink, color: "#fff" }}
            >
              Voir Pro+
            </button>
          )}
        </div>
      </div>
    );
  }

  const onInvite = async () => {
    setBusy(true);
    setMsg(null);
    setInviteToken(null);
    setError(null);
    const res = await inviteAccountant({
      plan,
      email,
      scopes: normalizeScopes(scopes),
      permissions: perms,
    });
    setBusy(false);
    if (res.status !== "OK") {
      setError(res.message || res.reason || "Invitation échouée");
      return;
    }
    setMsg(res.message || "Invitation créée.");
    setInviteToken(res.inviteToken || null);
    setEmail("");
    await refresh();
  };

  const onRevoke = async (id) => {
    if (!window.confirm("Révoquer l'accès immédiatement ? Le comptable ne verra plus ce dossier.")) return;
    setBusy(true);
    const res = await revokeAccountantGrant(id);
    setBusy(false);
    if (res.status !== "OK") {
      setError(res.message || "Révocation échouée");
      return;
    }
    setMsg("Accès révoqué immédiatement.");
    await refresh();
  };

  const onToggleScope = async (grant, key) => {
    const next = { ...normalizeScopes(grant.share_scopes), [key]: !grant.share_scopes?.[key] };
    setBusy(true);
    const res = await updateAccountantShare({ grantId: grant.id, scopes: next, plan });
    setBusy(false);
    if (res.status !== "OK") setError(res.message || "Mise à jour échouée");
    await refresh();
  };

  const onShowLog = async (grantId) => {
    setLogGrantId(grantId);
    const res = await listAccessLog(grantId);
    setLogEntries(res.entries || []);
  };

  return (
    <div>
      <h2 className="text-lg font-medium mb-1" style={{ color: C.ink }}>
        Mon comptable
      </h2>
      <p className="text-xs mb-4" style={{ color: C.muted }}>
        Partage explicite uniquement. Aucun e-mail d&apos;invitation automatique sans provider — tu transmets le
        jeton.
      </p>

      {error && (
        <p className="text-xs mb-3" style={{ color: C.alert }} role="alert">
          {error}
        </p>
      )}
      {msg && (
        <p className="text-xs mb-3" style={{ color: C.ok }} role="status">
          {msg}
        </p>
      )}
      {inviteToken && (
        <div className="rounded-2xl p-3 mb-4 text-xs" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
          <div className="font-medium mb-1">Jeton d&apos;invitation (à transmettre)</div>
          <code className="break-all select-all" style={{ color: C.ink }}>
            {inviteToken}
          </code>
          <div className="mt-1" style={{ color: C.muted }}>
            E-mail : NOT_SENT (pas de provider) — copie ce jeton pour ton comptable.
          </div>
        </div>
      )}

      <div className="rounded-2xl p-4 mb-4" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
        <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
          Inviter
        </div>
        <label className="block text-xs mb-1" style={{ color: C.muted }} htmlFor="acct-email">
          E-mail du comptable
        </label>
        <input
          id="acct-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-xl px-3 py-2 text-sm mb-3"
          style={{ border: `1px solid ${C.line}`, color: C.ink }}
          placeholder="comptable@cabinet.be"
          autoComplete="off"
        />
        <div className="text-xs mb-2" style={{ color: C.muted }}>
          Catégories partagées
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          {(["invoices", "expenses", "documents", "reports"]).map((k) => (
            <label key={k} className="text-xs flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={!!scopes[k]}
                onChange={() => setScopes((s) => ({ ...s, [k]: !s[k] }))}
              />
              {k}
            </label>
          ))}
        </div>
        <div className="text-xs mb-2" style={{ color: C.muted }}>
          Permissions
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          {(["view", "download", "comment", "modify"]).map((k) => (
            <label key={k} className="text-xs flex items-center gap-1.5" title={k === "modify" ? "Écriture ledger refusée côté RLS même si coché" : undefined}>
              <input
                type="checkbox"
                checked={!!perms[k]}
                disabled={k === "view"}
                onChange={() => setPerms((p) => ({ ...p, [k]: !p[k] }))}
              />
              {k}
              {k === "modify" ? " (UI only)" : ""}
            </label>
          ))}
        </div>
        <button
          type="button"
          disabled={busy || !email}
          onClick={() => void onInvite()}
          className="text-xs font-medium rounded-full px-3 py-1.5 disabled:opacity-50"
          style={{ background: C.ink, color: "#fff" }}
        >
          {busy ? "…" : "Créer l'invitation"}
        </button>
      </div>

      {!grants.length ? (
        <div className="rounded-2xl p-4" style={{ background: C.paper }}>
          <div className="font-medium text-sm">{EMPTY_COPY.grants.title}</div>
          <p className="text-xs mt-1" style={{ color: C.muted }}>
            {EMPTY_COPY.grants.body}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {grants.map((g) => (
            <li key={g.id} className="rounded-2xl p-4" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
              <div className="flex justify-between gap-2 items-start">
                <div>
                  <div className="font-medium text-sm" style={{ color: C.ink }}>
                    {g.label || g.accountant_email || "Comptable"}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                    Statut : {g.status}
                    {g.accountant_user_id ? ` · lié ${String(g.accountant_user_id).slice(0, 8)}…` : " · en attente d'acceptation"}
                  </div>
                </div>
                {g.status !== "revoked" && (
                  <button
                    type="button"
                    className="text-xs shrink-0"
                    style={{ color: C.alert }}
                    onClick={() => void onRevoke(g.id)}
                  >
                    Révoquer
                  </button>
                )}
              </div>
              {g.status !== "revoked" && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {(["invoices", "expenses", "documents", "reports"]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className="text-[11px] rounded-full px-2 py-1"
                      style={{
                        background: g.share_scopes?.[k] ? C.ink : C.paper,
                        color: g.share_scopes?.[k] ? "#fff" : C.muted,
                      }}
                      onClick={() => void onToggleScope(g, k)}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="text-xs mt-3 underline"
                style={{ color: C.muted }}
                onClick={() => void onShowLog(g.id)}
              >
                Journal d&apos;accès
              </button>
              {logGrantId === g.id && (
                <ul className="mt-2 space-y-1 max-h-40 overflow-auto">
                  {(logEntries || []).map((e) => (
                    <li key={e.id} className="text-[11px]" style={{ color: C.muted }}>
                      {e.created_at?.slice(0, 19)} · {e.action}
                      {e.resource_type ? ` · ${e.resource_type}` : ""}
                    </li>
                  ))}
                  {!logEntries.length && (
                    <li className="text-[11px]" style={{ color: C.muted }}>
                      Aucune entrée.
                    </li>
                  )}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
