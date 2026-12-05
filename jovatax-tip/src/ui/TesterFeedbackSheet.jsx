import React, { useEffect, useState } from "react";
import {
  ADMIN_PLAN_GRANT_MESSAGES,
  grantBetaTestPlan,
  listBetaPlanTargets,
  revokeBetaTestPlan,
} from "../billing/adminPlanGrant.js";

/** @typedef {"bug"|"suggestion"|"comprehension"|"missing_feature"|"other"} FeedbackKind */

export const FEEDBACK_KINDS = /** @type {const} */ ([
  { id: "bug", label: "Bug" },
  { id: "suggestion", label: "Suggestion" },
  { id: "comprehension", label: "Compréhension" },
  { id: "missing_feature", label: "Fonctionnalité manquante" },
  { id: "other", label: "Autre" },
]);

export const FEEDBACK_STORAGE_KEY = "jovatax.beta.feedback.v01";

/** Messages honnêtes — ne jamais dire « Connecte-toi » en offline volontaire. */
export const FEEDBACK_USER_MESSAGES = /** @type {const} */ ({
  OFFLINE: "Mode hors-ligne : feedback serveur indisponible. Copie locale enregistrée.",
  SESSION_EXPIRED: "Session expirée — reconnecte-toi pour envoyer le feedback au serveur.",
  NO_USER: "Reconnecte-toi pour envoyer le feedback au serveur.",
  GATE_DENIED:
    "Envoi serveur refusé (droits bêta ou consentements). Réaccepte les conditions si demandé, puis réessaie.",
  SERVER_ERROR: "Envoi serveur impossible. Réessaie dans un instant (copie locale conservée).",
});

/**
 * Classe une erreur Supabase/réseau en raison UI stable.
 * @param {string|undefined|null} raw
 * @returns {"OFFLINE"|"NO_SUPABASE"|"SESSION_EXPIRED"|"NO_USER"|"GATE_DENIED"|"SERVER_ERROR"|string}
 */
export function classifyFeedbackServerReason(raw) {
  if (
    raw === "OFFLINE" ||
    raw === "NO_SUPABASE" ||
    raw === "SESSION_EXPIRED" ||
    raw === "NO_USER" ||
    raw === "GATE_DENIED" ||
    raw === "SERVER_ERROR"
  ) {
    return raw;
  }
  const msg = String(raw || "").toLowerCase();
  if (!msg) return "SERVER_ERROR";
  if (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    msg.includes("fetch failed")
  ) {
    return "OFFLINE";
  }
  if (
    msg.includes("jwt") ||
    msg.includes("session") ||
    msg.includes("not authenticated") ||
    msg.includes("unauthorized") ||
    msg.includes("401")
  ) {
    return "SESSION_EXPIRED";
  }
  if (
    msg.includes("row-level security") ||
    msg.includes("rls") ||
    msg.includes("permission denied") ||
    msg.includes("42501") ||
    msg.includes("403") ||
    msg.includes("violates row-level")
  ) {
    return "GATE_DENIED";
  }
  return "SERVER_ERROR";
}

/**
 * @param {{ kind: FeedbackKind, message: string, createdAt?: string }} entry
 * @returns {{ ok: true, entry: object } | { ok: false, error: string }}
 */
export function validateAndBuildFeedback(entry) {
  const kind = entry?.kind;
  const message = String(entry?.message || "").trim();
  if (!FEEDBACK_KINDS.some((k) => k.id === kind)) {
    return { ok: false, error: "Choisis un type de feedback." };
  }
  if (message.length < 3) {
    return { ok: false, error: "Écris au moins quelques mots." };
  }
  if (message.length > 4000) {
    return { ok: false, error: "Message trop long (max 4000)." };
  }
  return {
    ok: true,
    entry: {
      kind,
      message,
      createdAt: entry.createdAt || new Date().toISOString(),
      version: "0.1",
    },
  };
}

/** @param {object} entry */
export function persistFeedbackLocal(entry) {
  if (typeof localStorage === "undefined") return;
  try {
    const prev = JSON.parse(localStorage.getItem(FEEDBACK_STORAGE_KEY) || "[]");
    const next = Array.isArray(prev) ? [...prev, entry] : [entry];
    localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(next.slice(-100)));
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Libellé UI selon raison serveur (offline ≠ session expirée ≠ gate).
 * @param {string|undefined|null} reason
 * @param {{ persistence?: boolean }} [ctx]
 */
export function feedbackFailureMessage(reason, ctx = {}) {
  const code = ctx.persistence === false ? "OFFLINE" : classifyFeedbackServerReason(reason);
  if (code === "OFFLINE" || code === "NO_SUPABASE") return FEEDBACK_USER_MESSAGES.OFFLINE;
  if (code === "SESSION_EXPIRED") return FEEDBACK_USER_MESSAGES.SESSION_EXPIRED;
  if (code === "NO_USER") return FEEDBACK_USER_MESSAGES.NO_USER;
  if (code === "GATE_DENIED") return FEEDBACK_USER_MESSAGES.GATE_DENIED;
  if (code === "SERVER_ERROR") return FEEDBACK_USER_MESSAGES.SERVER_ERROR;
  return FEEDBACK_USER_MESSAGES.SERVER_ERROR;
}

/**
 * Résout userId depuis la **session live** (JWT requis).
 * La prop React seule ne suffit pas : sans access_token l’insert RLS échoue
 * (auth.uid() null) alors que l’UI croit encore l’utilisateur connecté.
 * @param {string|null|undefined} _propUserId — conservé pour compat ; ignoré sans JWT
 * @param {import("@supabase/supabase-js").SupabaseClient | null} sb
 * @returns {Promise<{ userId: string|null, fromSession: boolean }>}
 */
export async function resolveFeedbackUserId(_propUserId, sb) {
  if (!sb?.auth?.getSession) return { userId: null, fromSession: false };
  try {
    const { data } = await sb.auth.getSession();
    let session = data?.session || null;
    if ((!session?.user?.id || !session?.access_token) && typeof sb.auth.refreshSession === "function") {
      try {
        const refreshed = await sb.auth.refreshSession();
        session = refreshed?.data?.session || null;
      } catch {
        /* keep prior session */
      }
    }
    const id = session?.user?.id || null;
    const token = session?.access_token || null;
    if (id && token) return { userId: id, fromSession: true };
    return { userId: null, fromSession: false };
  } catch {
    return { userId: null, fromSession: false };
  }
}

/**
 * Persistance serveur (RLS : membre bêta conforme + admin/owner lecture).
 * Exige une session Auth live (JWT) — pas seulement une prop userId.
 * @param {{ kind: string, message: string, version?: string }} entry
 * @param {{ userId?: string|null, email?: string|null, page?: string|null, persistence?: boolean }} meta
 */
export async function persistFeedbackServer(entry, meta) {
  const email = typeof meta === "string" ? null : meta?.email || null;
  const page = typeof meta === "string" ? null : meta?.page || null;
  const persistence = typeof meta === "string" ? undefined : meta?.persistence;
  const propUserId = typeof meta === "string" ? meta : meta?.userId || null;

  try {
    const { getSupabase, getSupabaseAsync, isSupabaseConfigured } = await import("../lib/supabase.js");
    if (persistence === false || !isSupabaseConfigured()) {
      return { ok: false, reason: "OFFLINE" };
    }
    const sb = (await getSupabaseAsync()) || getSupabase();
    if (!sb) return { ok: false, reason: "NO_SUPABASE" };

    const resolved = await resolveFeedbackUserId(propUserId, sb);
    const userId = resolved.userId;
    if (!userId) {
      // Persistence on but no live JWT → expired / absent (pas « offline »)
      return { ok: false, reason: "SESSION_EXPIRED" };
    }

    const row = {
      user_id: userId,
      kind: entry.kind,
      message: entry.message,
      app_version: entry.version || "0.1",
    };
    if (email) row.email = String(email).slice(0, 320);
    if (page) row.page = String(page).slice(0, 200);

    const { data, error } = await sb.from("jovatax_beta_feedback").insert(row).select("id").maybeSingle();
    if (error) {
      const code = classifyFeedbackServerReason(error.message);
      return { ok: false, reason: code, detail: error.message };
    }
    if (!data?.id) {
      return { ok: false, reason: "GATE_DENIED", detail: "insert sans id retourné" };
    }
    return { ok: true, userId, id: data.id, fromSession: resolved.fromSession };
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return { ok: false, reason: classifyFeedbackServerReason(detail), detail };
  }
}

/**
 * Lecture owner (admin) — tous les feedbacks.
 * @param {boolean} isAdmin
 * @returns {Promise<{ ok: true, rows: any[] } | { ok: false, error: string, rows: any[] }>}
 */
export async function fetchOwnerFeedback(isAdmin) {
  if (!isAdmin) return { ok: true, rows: [] };
  try {
    const { getSupabase } = await import("../lib/supabase.js");
    const sb = getSupabase();
    if (!sb) return { ok: false, error: "Supabase non configuré.", rows: [] };
    const { data, error } = await sb
      .from("jovatax_beta_feedback")
      .select("id,user_id,email,kind,message,page,app_version,created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) return { ok: false, error: error.message, rows: [] };
    return { ok: true, rows: data || [] };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), rows: [] };
  }
}

/**
 * Formulaire feedback testeur — catégories PRIVATE BETA + canal serveur.
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   onSubmitted?: (entry: object, meta?: { server: boolean }) => void,
 *   userId?: string|null,
 *   userEmail?: string|null,
 *   pageHint?: string|null,
 *   isAdmin?: boolean,
 *   persistence?: boolean,
 *   onPlanGrantChanged?: () => void,
 *   Sheet: React.ComponentType<any>,
 *   C: Record<string, string>,
 * }} props
 */
export function TesterFeedbackSheet({
  open,
  onClose,
  onSubmitted,
  userId,
  userEmail = null,
  pageHint = null,
  isAdmin = false,
  persistence = true,
  onPlanGrantChanged,
  Sheet,
  C,
}) {
  const [kind, setKind] = useState(/** @type {FeedbackKind} */ ("bug"));
  const [message, setMessage] = useState("");
  const [error, setError] = useState(/** @type {string|null} */ (null));
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [serverNote, setServerNote] = useState(/** @type {string|null} */ (null));
  const [ownerRows, setOwnerRows] = useState(/** @type {any[]} */ ([]));
  const [ownerLoading, setOwnerLoading] = useState(false);
  const [ownerError, setOwnerError] = useState(/** @type {string|null} */ (null));
  const [tab, setTab] = useState(/** @type {"form"|"owner"|"proTest"} */ ("form"));
  const [planTargets, setPlanTargets] = useState(/** @type {any[]} */ ([]));
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState(/** @type {string|null} */ (null));
  const [planNote, setPlanNote] = useState(/** @type {string|null} */ (null));
  const [planBusyId, setPlanBusyId] = useState(/** @type {string|null} */ (null));
  const [grantReason, setGrantReason] = useState("");

  const offline = persistence === false;
  const noSession = !offline && !userId;

  const loadOwnerInbox = async () => {
    if (!isAdmin) return;
    setOwnerLoading(true);
    setOwnerError(null);
    const result = await fetchOwnerFeedback(true);
    setOwnerRows(result.rows);
    setOwnerError(result.ok ? null : result.error || "Lecture impossible.");
    setOwnerLoading(false);
  };

  const loadPlanTargets = async () => {
    if (!isAdmin) return;
    setPlanLoading(true);
    setPlanError(null);
    const result = await listBetaPlanTargets();
    setPlanTargets(result.members || []);
    if (!result.ok) {
      if (result.reason === "FORBIDDEN") setPlanError(ADMIN_PLAN_GRANT_MESSAGES.FORBIDDEN);
      else if (result.reason === "OFFLINE" || result.reason === "NO_SUPABASE") {
        setPlanError(ADMIN_PLAN_GRANT_MESSAGES.OFFLINE);
      } else setPlanError(result.error || "Liste testeurs indisponible.");
    }
    setPlanLoading(false);
  };

  useEffect(() => {
    if (!open || !isAdmin) return;
    void loadOwnerInbox();
  }, [open, isAdmin]);

  const reset = () => {
    setKind("bug");
    setMessage("");
    setError(null);
    setDone(false);
    setSubmitting(false);
    setServerNote(null);
    setTab("form");
    setPlanNote(null);
    setPlanError(null);
    setPlanBusyId(null);
    setGrantReason("");
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = async () => {
    if (submitting) return;
    const built = validateAndBuildFeedback({ kind, message });
    if (!built.ok) {
      setError(built.error);
      return;
    }
    setSubmitting(true);
    setError(null);
    setServerNote(null);
    // Copie locale de secours — ne compte pas comme « envoyé » serveur.
    persistFeedbackLocal(built.entry);
    const remote = await persistFeedbackServer(built.entry, {
      userId: userId || null,
      email: userEmail,
      page: pageHint,
      persistence,
    });
    setSubmitting(false);

    if (remote.ok) {
      setServerNote("Enregistré côté serveur — visible dans Retours bêta (admin).");
      onSubmitted?.(built.entry, { server: true });
      setDone(true);
      if (isAdmin) void loadOwnerInbox();
      return;
    }

    const code = classifyFeedbackServerReason(remote.reason);
    const honest = feedbackFailureMessage(code, { persistence });
    setError(honest);

    // Hors-ligne volontaire / Supabase absent : succès local explicite uniquement.
    if (code === "OFFLINE" || code === "NO_SUPABASE") {
      setServerNote("Copie locale enregistrée (serveur hors-ligne).");
      onSubmitted?.(built.entry, { server: false });
      setDone(true);
      return;
    }

    // Session / gate / autre : rester sur le formulaire — pas de faux succès.
    setServerNote(
      remote.detail
        ? `Copie locale conservée — pas encore sur le serveur (${code}).`
        : "Copie locale conservée — pas encore sur le serveur."
    );
  };

  const onGrant = async (targetUserId) => {
    if (planBusyId || offline) return;
    setPlanBusyId(targetUserId);
    setPlanNote(null);
    setPlanError(null);
    const result = await grantBetaTestPlan({
      targetUserId,
      plan: "pro_plus",
      reason: grantReason.trim() || "Pro test bêta indépendant",
    });
    setPlanBusyId(null);
    if (!result.ok) {
      if (result.reason === "FORBIDDEN") setPlanError(ADMIN_PLAN_GRANT_MESSAGES.FORBIDDEN);
      else if (result.reason === "NOT_ACTIVE") setPlanError(ADMIN_PLAN_GRANT_MESSAGES.NOT_ACTIVE);
      else if (result.reason === "MOLLIE_PROTECTED") setPlanError(ADMIN_PLAN_GRANT_MESSAGES.MOLLIE_PROTECTED);
      else if (result.reason === "OFFLINE" || result.reason === "NO_SUPABASE") {
        setPlanError(ADMIN_PLAN_GRANT_MESSAGES.OFFLINE);
      } else setPlanError(result.error || "Grant impossible.");
      return;
    }
    setPlanNote(ADMIN_PLAN_GRANT_MESSAGES.GRANT_OK);
    onPlanGrantChanged?.();
    void loadPlanTargets();
  };

  const onRevoke = async (targetUserId) => {
    if (planBusyId || offline) return;
    setPlanBusyId(targetUserId);
    setPlanNote(null);
    setPlanError(null);
    const result = await revokeBetaTestPlan({
      targetUserId,
      reason: grantReason.trim() || "Fin Pro test bêta",
    });
    setPlanBusyId(null);
    if (!result.ok) {
      if (result.reason === "FORBIDDEN") setPlanError(ADMIN_PLAN_GRANT_MESSAGES.FORBIDDEN);
      else if (result.reason === "MOLLIE_PROTECTED") setPlanError(ADMIN_PLAN_GRANT_MESSAGES.MOLLIE_PROTECTED);
      else if (result.reason === "OFFLINE" || result.reason === "NO_SUPABASE") {
        setPlanError(ADMIN_PLAN_GRANT_MESSAGES.OFFLINE);
      } else setPlanError(result.error || "Révocation impossible.");
      return;
    }
    setPlanNote(ADMIN_PLAN_GRANT_MESSAGES.REVOKE_OK);
    onPlanGrantChanged?.();
    void loadPlanTargets();
  };

  return (
    <Sheet open={open} onClose={close} titre="Feedback testeur">
      {isAdmin && (
        <div className="flex flex-wrap gap-2 mb-4 text-xs">
          <button
            type="button"
            onClick={() => setTab("form")}
            className="rounded-lg px-2.5 py-1"
            style={{ background: tab === "form" ? C.ink : C.paper, color: tab === "form" ? "#fff" : C.ink }}
          >
            Nouveau
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("owner");
              void loadOwnerInbox();
            }}
            className="rounded-lg px-2.5 py-1"
            style={{ background: tab === "owner" ? C.ink : C.paper, color: tab === "owner" ? "#fff" : C.ink }}
            data-testid="beta-feedback-owner-tab"
          >
            Retours bêta ({ownerRows.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("proTest");
              void loadPlanTargets();
            }}
            className="rounded-lg px-2.5 py-1"
            style={{ background: tab === "proTest" ? C.ink : C.paper, color: tab === "proTest" ? "#fff" : C.ink }}
            data-testid="beta-pro-test-tab"
          >
            Pro test bêta
          </button>
        </div>
      )}

      {tab === "proTest" && isAdmin ? (
        <div className="space-y-3 max-h-[55vh] overflow-y-auto" data-testid="beta-pro-test-panel">
          <p className="text-xs" style={{ color: C.muted }} data-testid="beta-pro-test-disclaimer">
            Accès <strong style={{ color: C.ink }}>Pro test bêta</strong> — distinct d’un abonnement Mollie payé. Aucun
            paiement réel. Cap bêta : 1 admin + max 10 testeurs ACTIVE.
          </p>
          <label className="block text-xs" style={{ color: C.muted }}>
            Motif (journal d’audit)
            <input
              type="text"
              value={grantReason}
              onChange={(e) => setGrantReason(e.target.value)}
              maxLength={500}
              placeholder="Ex. scénario indépendant Pro+"
              className="mt-1 w-full rounded-xl px-3 py-2 text-sm"
              style={{ background: C.paper, border: `1px solid ${C.line}`, color: C.ink }}
              data-testid="beta-pro-test-reason"
            />
          </label>
          {planLoading && (
            <p className="text-xs" style={{ color: C.muted }} data-testid="beta-pro-test-loading">
              Chargement des membres ACTIVE…
            </p>
          )}
          {planError && (
            <p className="text-xs" style={{ color: C.alert }} role="alert" data-testid="beta-pro-test-error">
              {planError}
            </p>
          )}
          {planNote && (
            <p className="text-xs" style={{ color: C.ink }} role="status" data-testid="beta-pro-test-note">
              {planNote}
            </p>
          )}
          {!planLoading && !planError && planTargets.length === 0 ? (
            <p className="text-xs" style={{ color: C.muted }} data-testid="beta-pro-test-empty">
              Aucun membre ACTIVE à afficher.
            </p>
          ) : (
            planTargets.map((m) => (
              <div
                key={m.userId}
                className="rounded-xl p-3 text-xs space-y-2"
                style={{ background: C.paper, border: `1px solid ${C.line}` }}
                data-testid={`beta-pro-test-row-${m.userId}`}
              >
                <div className="font-medium" style={{ color: C.ink }}>
                  {m.email || m.userId}
                  {m.role === "admin" ? " · admin" : " · testeur"}
                </div>
                <p style={{ color: C.muted }}>
                  {m.testAccess || m.planSource === "admin"
                    ? `Pro test bêta actif (${m.plan}) — aucun paiement`
                    : m.planSource === "mollie"
                      ? `Abonnement Mollie (${m.plan}) — non modifiable ici`
                      : `Droits : ${m.plan} · source ${m.planSource}`}
                </p>
                <div className="flex flex-wrap gap-2">
                  {m.planSource !== "mollie" && !m.testAccess && (
                    <button
                      type="button"
                      disabled={!!planBusyId || offline}
                      onClick={() => void onGrant(m.userId)}
                      className="rounded-lg px-2.5 py-1.5 font-medium disabled:opacity-50"
                      style={{ background: C.ink, color: "#fff" }}
                      data-testid={`beta-pro-test-grant-${m.userId}`}
                    >
                      {planBusyId === m.userId ? "…" : "Accorder Pro test"}
                    </button>
                  )}
                  {(m.testAccess || m.planSource === "admin") && (
                    <button
                      type="button"
                      disabled={!!planBusyId || offline}
                      onClick={() => void onRevoke(m.userId)}
                      className="rounded-lg px-2.5 py-1.5 font-medium disabled:opacity-50"
                      style={{ background: C.paper, color: C.ink, border: `1px solid ${C.line}` }}
                      data-testid={`beta-pro-test-revoke-${m.userId}`}
                    >
                      {planBusyId === m.userId ? "…" : "Révoquer accès test"}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
          <button type="button" onClick={close} className="w-full rounded-2xl py-3 font-medium" style={{ background: C.ink, color: "#fff" }}>
            Fermer
          </button>
        </div>
      ) : tab === "owner" && isAdmin ? (
        <div className="space-y-3 max-h-[50vh] overflow-y-auto" data-testid="beta-feedback-owner-list">
          {ownerLoading && (
            <p className="text-xs" style={{ color: C.muted }} data-testid="beta-feedback-owner-loading">
              Chargement des retours…
            </p>
          )}
          {ownerError && (
            <p className="text-xs" style={{ color: C.alert }} role="alert" data-testid="beta-feedback-owner-error">
              {ownerError}
            </p>
          )}
          {!ownerLoading && !ownerError && ownerRows.length === 0 ? (
            <p className="text-xs" style={{ color: C.muted }} data-testid="beta-feedback-owner-empty">
              Aucun feedback serveur pour l’instant.
            </p>
          ) : (
            ownerRows.map((row) => (
              <div key={row.id} className="rounded-xl p-3 text-xs" style={{ background: C.paper, border: `1px solid ${C.line}` }}>
                <div className="font-medium mb-1" style={{ color: C.ink }}>
                  {FEEDBACK_KINDS.find((k) => k.id === row.kind)?.label || row.kind}
                  {row.email ? ` · ${row.email}` : ""}
                </div>
                <p style={{ color: C.ink }}>{row.message}</p>
                <p className="mt-1 opacity-70" style={{ color: C.muted }}>
                  {row.created_at ? new Date(row.created_at).toLocaleString("fr-BE") : ""}
                  {row.page ? ` · ${row.page}` : ""}
                </p>
              </div>
            ))
          )}
          <button type="button" onClick={close} className="w-full rounded-2xl py-3 font-medium" style={{ background: C.ink, color: "#fff" }}>
            Fermer
          </button>
        </div>
      ) : done ? (
        <div className="space-y-4">
          <p className="text-sm" style={{ color: C.ink }}>
            Merci — ton retour est enregistré pour la PRIVATE BETA V0.1.
          </p>
          {serverNote && (
            <p className="text-xs" style={{ color: C.muted }} data-testid="beta-feedback-server-note">
              {serverNote}
            </p>
          )}
          {error && (
            <p className="text-xs" style={{ color: C.alert }} role="alert" data-testid="beta-feedback-error">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={close}
            className="w-full rounded-2xl py-3 font-medium"
            style={{ background: C.ink, color: "#fff" }}
          >
            Fermer
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {(offline || noSession) && (
            <p
              className="text-xs rounded-xl px-3 py-2"
              style={{ background: C.paper, border: `1px solid ${C.line}`, color: C.muted }}
              data-testid="beta-feedback-session-banner"
              role="status"
            >
              {offline
                ? "BETA hors-ligne — le feedback reste en copie locale (serveur indisponible)."
                : "Pas de session Auth — reconnecte-toi pour envoyer au serveur (copie locale possible)."}
            </p>
          )}
          <p className="text-xs" style={{ color: C.muted }}>
            Bug, suggestion, compréhension, fonctionnalité manquante ou autre — le propriétaire peut consulter les retours
            serveur.
          </p>
          <div className="space-y-2">
            {FEEDBACK_KINDS.map((k) => (
              <label key={k.id} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="radio"
                  name="feedback-kind"
                  checked={kind === k.id}
                  onChange={() => setKind(k.id)}
                  disabled={submitting}
                />
                <span style={{ color: C.ink }}>{k.label}</span>
              </label>
            ))}
          </div>
          <textarea
            className="w-full rounded-xl px-3 py-2 text-sm min-h-[120px]"
            placeholder="Décris le bug, la suggestion, le point de compréhension ou la fonctionnalité manquante…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            style={{ background: C.paper, border: `1px solid ${C.line}`, color: C.ink }}
            data-testid="beta-feedback-message"
            disabled={submitting}
          />
          {error && (
            <p className="text-xs" style={{ color: C.alert }} role="alert" data-testid="beta-feedback-error">
              {error}
            </p>
          )}
          {serverNote && (
            <p className="text-xs" style={{ color: C.muted }} data-testid="beta-feedback-server-note">
              {serverNote}
            </p>
          )}
          <button
            type="button"
            onClick={() => void submit()}
            className="w-full rounded-2xl py-3 font-medium disabled:opacity-60"
            style={{ background: C.ink, color: "#fff" }}
            data-testid="beta-feedback-submit"
            disabled={submitting}
          >
            {submitting
              ? "Envoi…"
              : offline
                ? "Enregistrer en local"
                : noSession
                  ? "Enregistrer (local si pas de session)"
                  : "Envoyer le feedback"}
          </button>
        </div>
      )}
    </Sheet>
  );
}
