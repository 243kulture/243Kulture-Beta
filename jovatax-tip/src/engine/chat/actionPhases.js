// @ts-check

/**
 * Phases d'action assistant — jamais confondre explication et exécution.
 * @typedef {"explanation"|"estimation"|"proposal"|"pending_confirmation"|"executed_verified"|"blocked"|"out_of_scope"} ActionPhase
 */

/** @type {Record<ActionPhase, string>} */
export const ACTION_PHASE_LABELS = {
  explanation: "Explication",
  estimation: "Estimation (moteur)",
  proposal: "Proposition",
  pending_confirmation: "En attente de confirmation",
  executed_verified: "Exécuté et vérifié",
  blocked: "Bloqué",
  out_of_scope: "Hors périmètre",
};

/** Actions sensibles : confirmation explicite obligatoire avant exécution. */
export const SENSITIVE_ACTION_KINDS = new Set([
  "save_profile",
  "remind_invoice",
  "create_invoice",
  "archive_expense",
  "send_peppol",
  "start_payment",
  "delete_data",
]);

/**
 * @param {string} kind
 * @returns {boolean}
 */
export function requiresExplicitConfirm(kind) {
  return SENSITIVE_ACTION_KINDS.has(kind);
}

/**
 * Déduit la phase d'une réponse assistant (honnêteté produit).
 * @param {{ outOfScope?: boolean, premiumRequired?: boolean, pendingAction?: any, confidence?: { status?: string }, data?: any, blocked?: boolean }} reply
 * @returns {ActionPhase}
 */
export function deriveActionPhase(reply) {
  if (!reply) return "explanation";
  if (reply.outOfScope) return "out_of_scope";
  if (reply.blocked) return "blocked";
  if (reply.pendingAction) return "pending_confirmation";
  if (reply.premiumRequired) return "blocked";
  const st = reply.confidence?.status;
  if (st === "MISSING_INFORMATION") return "proposal";
  if (st === "ESTIMATE" || st === "ACCOUNTANT_REQUIRED" || st === "RULE_CONFLICT") return "estimation";
  if (st === "CONFIRMED" && reply.data != null) return "estimation";
  return "explanation";
}

/**
 * Résultat post-confirmation : vérifie que l'effet attendu est présent dans le workspace.
 * @param {{ kind: string, payload?: any }} action
 * @param {{ profile?: any, factures?: any[], depenses?: any[] }} workspace
 * @returns {{ verified: boolean, phase: ActionPhase, detail: string }}
 */
export function verifyExecutedAction(action, workspace = {}) {
  if (!action) {
    return { verified: false, phase: "blocked", detail: "Aucune action à vérifier." };
  }
  if (action.kind === "save_profile") {
    const keys = Object.keys(action.payload || {});
    const profile = workspace.profile || {};
    const ok = keys.every((k) => {
      const node = profile[k];
      const expected = action.payload[k];
      if (node && typeof node === "object" && "value" in node) return node.value === expected;
      return node === expected;
    });
    return {
      verified: ok,
      phase: ok ? "executed_verified" : "blocked",
      detail: ok
        ? "Profil mis à jour et vérifié dans le workspace."
        : "Profil non vérifié — l'enregistrement n'apparaît pas encore.",
    };
  }
  if (action.kind === "remind_invoice") {
    const id = action.payload?.id;
    const f = (workspace.factures || []).find((x) => x.id === id);
    const ok = !!f && (f.statut === "relancée" || f.statut === "relancee");
    return {
      verified: ok,
      phase: ok ? "executed_verified" : "blocked",
      detail: ok
        ? `Facture ${id} marquée relancée (statut local vérifié). Aucun e-mail n'a été envoyé automatiquement.`
        : `Impossible de vérifier le statut relancée pour ${id}.`,
    };
  }
  if (action.kind === "send_peppol" || action.kind === "start_payment") {
    return {
      verified: false,
      phase: "blocked",
      detail: "Action réseau non exécutable sans credentials / confirmation serveur.",
    };
  }
  return {
    verified: false,
    phase: "proposal",
    detail: "Vérification non applicable pour ce type d'action.",
  };
}
