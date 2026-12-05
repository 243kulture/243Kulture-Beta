// @ts-check
import React, { useCallback, useEffect, useState } from "react";
import { getSupabase } from "../lib/supabase.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import {
  acceptAccountantInvite,
  listAccountantGrants,
  addAccountantComment,
  canComment,
  canDownload,
} from "./grants.js";

const C = { ink: "#14161F", muted: "#6E7480", line: "#DCE0E6", paper: "#ECEEF1", surface: "#FFFFFF", alert: "#B33A2B", ok: "#1F6B4A" };

export function PortailComptable() {
  const { user } = useAuth();
  const [grants, setGrants] = useState(/** @type {any[]} */ ([]));
  const [invoicesByClient, setInvoicesByClient] = useState(/** @type {Record<string, any[]>} */ ({}));
  const [expensesByClient, setExpensesByClient] = useState(/** @type {Record<string, any[]>} */ ({}));
  const [inbox, setInbox] = useState(/** @type {any[]} */ ([]));
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState(/** @type {string | null} */ (null));
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [commentDraft, setCommentDraft] = useState(/** @type {Record<string, string>} */ ({}));

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb || !user?.id) return;
    setError(null);
    const gRes = await listAccountantGrants(user.id);
    if (gRes.status !== "OK") {
      setError(gRes.reason || "Chargement grants échoué");
      return;
    }
    const g = gRes.grants || [];
    setGrants(g);

    const invMap = {};
    const expMap = {};
    for (const grant of g) {
      const scopes = grant.share_scopes || {};
      if (scopes.invoices) {
        const { data: inv } = await sb.from("jovatax_invoices").select("id,payload").eq("user_id", grant.client_user_id);
        invMap[grant.client_user_id] = inv || [];
      } else {
        invMap[grant.client_user_id] = [];
      }
      if (scopes.expenses) {
        const { data: exp } = await sb.from("jovatax_expenses").select("id,payload").eq("user_id", grant.client_user_id);
        expMap[grant.client_user_id] = exp || [];
      } else {
        expMap[grant.client_user_id] = [];
      }
      // Journal accès lecture (honnête)
      await sb.rpc("jovatax_log_accountant_access", {
        p_grant_id: grant.id,
        p_action: "portal_view",
        p_resource_type: "dossier",
        p_resource_id: null,
        p_meta: {},
      });
    }
    setInvoicesByClient(invMap);
    setExpensesByClient(expMap);

    const { data: inboxRows } = await sb
      .from("jovatax_accountant_inbox")
      .select("id, grant_id, client_user_id, kind, title, body, status, created_at")
      .eq("accountant_user_id", user.id)
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(40);
    setInbox(inboxRows || []);
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const onAccept = async () => {
    setMsg(null);
    setError(null);
    const res = await acceptAccountantInvite(token.trim());
    if (res.status !== "OK") {
      setError(res.message || res.reason || "Acceptation refusée");
      return;
    }
    setMsg("Invitation acceptée — accès limité aux scopes accordés.");
    setToken("");
    await load();
  };

  const onComment = async (grant) => {
    const body = (commentDraft[grant.id] || "").trim();
    if (!body) return;
    const res = await addAccountantComment({ grantId: grant.id, body });
    if (res.status !== "OK") {
      setError(res.reason || "Commentaire refusé (permission ?)");
      return;
    }
    setCommentDraft((d) => ({ ...d, [grant.id]: "" }));
    setMsg("Commentaire enregistré.");
  };

  const markInboxDone = async (id) => {
    const sb = getSupabase();
    if (!sb) return;
    await sb.from("jovatax_accountant_inbox").update({ status: "done", updated_at: new Date().toISOString() }).eq("id", id);
    await load();
  };

  if (error) {
    return (
      <p className="text-sm" style={{ color: C.alert }} role="alert">
        {error}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-medium" style={{ color: C.ink }}>
          Portail comptable
        </h2>
        <p className="text-xs mt-1" style={{ color: C.muted }}>
          Accès lecture via grants actifs + scopes. Aucun autre client. Écriture ledger refusée.
        </p>
      </div>

      {msg && (
        <p className="text-xs" style={{ color: C.ok }} role="status">
          {msg}
        </p>
      )}

      <div className="rounded-2xl p-4" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
        <div className="text-xs font-medium mb-2" style={{ color: C.ink }}>
          Accepter une invitation
        </div>
        <input
          type="text"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Coller le jeton"
          className="w-full rounded-xl px-3 py-2 text-sm mb-2"
          style={{ border: `1px solid ${C.line}` }}
          aria-label="Jeton d'invitation comptable"
        />
        <button
          type="button"
          disabled={!token.trim()}
          onClick={() => void onAccept()}
          className="text-xs font-medium rounded-full px-3 py-1.5 disabled:opacity-50"
          style={{ background: C.ink, color: "#fff" }}
        >
          Accepter
        </button>
      </div>

      <div>
        <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
          Boîte d&apos;attention ({inbox.length})
        </div>
        {!inbox.length ? (
          <p className="text-xs" style={{ color: C.muted }}>
            Rien en attente.
          </p>
        ) : (
          <ul className="space-y-2">
            {inbox.map((item) => (
              <li key={item.id} className="rounded-xl p-3 text-xs" style={{ background: C.paper }}>
                <div className="font-medium" style={{ color: C.ink }}>
                  {item.title}
                </div>
                <div style={{ color: C.muted }}>{item.body}</div>
                <button type="button" className="mt-1 underline" style={{ color: C.muted }} onClick={() => void markInboxDone(item.id)}>
                  Marquer traité
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!grants.length ? (
        <p className="text-sm" style={{ color: C.muted }}>
          Aucun client ne t&apos;a associé comme comptable pour l&apos;instant.
        </p>
      ) : (
        grants.map((g) => (
          <div key={g.id} className="rounded-2xl p-4" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
            <div className="font-medium text-sm" style={{ color: C.ink }}>
              Client {String(g.client_user_id).slice(0, 8)}…
            </div>
            <div className="text-xs mt-1" style={{ color: C.muted }}>
              Scopes :{" "}
              {Object.entries(g.share_scopes || {})
                .filter(([, v]) => v)
                .map(([k]) => k)
                .join(", ") || "aucun"}
              {" · "}
              perms : view
              {canDownload(g) ? "+download" : ""}
              {canComment(g) ? "+comment" : ""}
              {" · modify ledger: non"}
            </div>
            <div className="text-xs mt-2" style={{ color: C.muted }}>
              {(invoicesByClient[g.client_user_id] || []).length} facture(s)
              {" · "}
              {(expensesByClient[g.client_user_id] || []).length} dépense(s)
            </div>
            {canComment(g) && (
              <div className="mt-3">
                <label className="text-[11px]" style={{ color: C.muted }} htmlFor={`cmt-${g.id}`}>
                  Commentaire
                </label>
                <textarea
                  id={`cmt-${g.id}`}
                  rows={2}
                  value={commentDraft[g.id] || ""}
                  onChange={(e) => setCommentDraft((d) => ({ ...d, [g.id]: e.target.value }))}
                  className="w-full rounded-xl px-2 py-1.5 text-xs mt-1"
                  style={{ border: `1px solid ${C.line}` }}
                />
                <button
                  type="button"
                  className="text-xs mt-1 rounded-full px-2 py-1"
                  style={{ background: C.paper, color: C.ink }}
                  onClick={() => void onComment(g)}
                >
                  Publier
                </button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

/** @param {string} userId */
export async function userHasComptablePortal(userId) {
  const sb = getSupabase();
  if (!sb) return false;
  const { count } = await sb
    .from("jovatax_accountant_grants")
    .select("id", { count: "exact", head: true })
    .eq("accountant_user_id", userId)
    .eq("status", "active");
  return (count || 0) > 0;
}
