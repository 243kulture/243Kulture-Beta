// @ts-check
/**
 * P0 — Mapping gates G1–G10 → messages FR + sévérité UI.
 * G9 = info (« confirm requis »), jamais erreur bloquante d'affichage.
 */

/** @typedef {"block"|"warning"|"info"} GateSeverity */

/** Gates qui bloquent « Accepter le brouillon » en P0. */
export const DRAFT_ACCEPT_BLOCKING_GATES = Object.freeze([
  "G2",
  "G3",
  "G4",
  "G6",
  "G7",
  "G8",
  "G10",
]);

/** @type {Record<string, { severity: GateSeverity, fr: string }>} */
const GATE_COPY = Object.freeze({
  G1: {
    severity: "warning",
    fr: "Lecture incertaine — vérifie les montants avant d’accepter le brouillon.",
  },
  G2: {
    severity: "block",
    fr: "Complète les champs manquants avant d’accepter le brouillon.",
  },
  G3: {
    severity: "block",
    fr: "Les montants HT / TVA / TTC ne coïncident pas.",
  },
  G4: {
    severity: "block",
    fr: "TVA à vérifier (taux belge ou cohérence).",
  },
  G5: {
    severity: "warning",
    fr: "Classement peu fiable — choisis une catégorie.",
  },
  G6: {
    severity: "block",
    fr: "Cette dépense ressemble à un doublon.",
  },
  G7: {
    severity: "block",
    fr: "L’écriture n’est pas équilibrée — ne pas accepter ce brouillon.",
  },
  G8: {
    severity: "block",
    fr: "Compte hors plan simplifié — contacte ton comptable si besoin.",
  },
  G9: {
    severity: "info",
    fr: "Validation manuelle requise.",
  },
  G10: {
    severity: "block",
    fr: "Une écriture avec cette clé existe déjà (même facture).",
  },
});

/**
 * Message FR stable pour un gate (E-P0-UI-01).
 * @param {{ id: string, pass?: boolean, code?: string, message?: string }} gate
 * @returns {{ id: string, pass: boolean, code?: string, severity: GateSeverity, userMessage: string, technicalMessage?: string }}
 */
export function presentGate(gate) {
  const id = String(gate?.id || "");
  const meta = GATE_COPY[id] || { severity: /** @type {GateSeverity} */ ("warning"), fr: "Contrôle à vérifier." };
  const pass = gate?.pass === true;
  let userMessage = meta.fr;

  if (id === "G2" && gate?.message) {
    const m = String(gate.message).replace(/^Champs manquants\s*:\s*/i, "").replace(/\.$/, "");
    userMessage = m ? `Complète : ${m}.` : meta.fr;
  }
  if (id === "G4" && gate?.code === "VAT_GATE_FAIL") {
    if (/ACCOUNTANT_REQUIRED/i.test(String(gate.message || ""))) {
      userMessage = "Avis comptable recommandé.";
    }
  }
  if (id === "G6" && gate?.message) {
    userMessage = String(gate.message);
  }
  if (id === "G7" && gate?.message) {
    userMessage = String(gate.message);
  }
  if (id === "G8" && gate?.message && /hors plan/i.test(gate.message)) {
    userMessage = meta.fr;
  }
  if (id === "G10" && gate?.message) {
    userMessage = meta.fr;
  }

  return {
    id,
    pass,
    code: gate?.code,
    severity: pass && id === "G9" ? "info" : meta.severity,
    userMessage: pass ? (id === "G9" ? meta.fr : "OK") : userMessage,
    technicalMessage: gate?.message,
  };
}

/**
 * @param {Array<{ id: string, pass?: boolean, code?: string, message?: string }>} gateResults
 */
export function presentGates(gateResults = []) {
  return gateResults.map(presentGate);
}

/**
 * Peut-on accepter le brouillon (pas poster) ?
 * @param {{
 *   status?: string,
 *   ok?: boolean,
 *   postingId?: any,
 *   ledgerPersisted?: boolean,
 *   enclosedAutoPostActive?: boolean,
 *   confirmRequired?: boolean,
 *   gateResults?: Array<{ id: string, pass?: boolean }>,
 *   reason?: string,
 * }} draftResult
 */
export function canAcceptDraft(draftResult) {
  if (!draftResult) return { ok: false, reason: "NO_DRAFT" };
  if (draftResult.status !== "DRAFT") return { ok: false, reason: "NOT_DRAFT" };
  if (draftResult.postingId != null) return { ok: false, reason: "HAS_POSTING_ID" };
  if (draftResult.ledgerPersisted === true) return { ok: false, reason: "LEDGER_PERSISTED" };
  if (draftResult.enclosedAutoPostActive === true) return { ok: false, reason: "AUTO_POST_ON" };
  if (draftResult.reason === "MISSING_TTC" || draftResult.ok === false && !(draftResult.gateResults || []).length) {
    return { ok: false, reason: "MISSING_TTC" };
  }
  const fails = (draftResult.gateResults || []).filter(
    (g) => !g.pass && DRAFT_ACCEPT_BLOCKING_GATES.includes(g.id)
  );
  if (fails.length) {
    return { ok: false, reason: fails.map((g) => g.id).join(",") };
  }
  return { ok: true, reason: null };
}

/**
 * Snapshot FR stable (tests E-P0-UI-01).
 */
export function gateMessageSnapshot() {
  return Object.fromEntries(
    Object.entries(GATE_COPY).map(([id, v]) => [id, { severity: v.severity, fr: v.fr }])
  );
}
