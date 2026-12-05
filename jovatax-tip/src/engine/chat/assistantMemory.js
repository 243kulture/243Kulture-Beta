// @ts-check

/**
 * Mémoire conversationnelle pure (pas de réseau).
 * Isolation : toujours scoped par userId — jamais de merge cross-user.
 * Mémoire ≠ ledger fiscal officiel.
 * Jamais inventer un souvenir ni marquer un travail non exécuté comme fait.
 */

export const MEMORY_DISCLAIMER =
  "Mémoire assistant ≠ données comptables officielles ni déclaration fiscale.";

/** @typedef {"CONFIRMED"|"ESTIMATE"|"PENDING"|"EXECUTED"|"MISSING_INFORMATION"} WorkConfidence */

/**
 * @typedef {Object} WorkCalculation
 * @property {string} id
 * @property {string} label
 * @property {WorkConfidence} status
 * @property {any} [value]
 * @property {string} at
 * @property {boolean} [executed]
 */

/**
 * @typedef {Object} WorkTask
 * @property {string} id
 * @property {string} label
 * @property {"in_progress"|"pending"|"blocked"|"done"} status
 * @property {string} [note]
 * @property {string} at
 */

/**
 * @typedef {Object} WorkState
 * @property {WorkTask[]} pendingTasks
 * @property {{ field?: string, question: string }[]} missingInfo
 * @property {string[]} nextSteps
 * @property {WorkCalculation[]} calculations
 * @property {string|null} lastUserMessage
 * @property {string|null} lastAssistantIntent
 * @property {string|null} leftOffSummary
 */

/**
 * @typedef {Object} AssistantMemory
 * @property {string} userId
 * @property {Record<string, any>} preferences
 * @property {Record<string, any>} confirmedFacts
 * @property {{ id: string, kind: string, label: string, at: string, verified?: boolean }[]} decisions
 * @property {WorkState} workState
 * @property {string} disclaimer
 * @property {string} [updatedAt]
 */

/** @returns {WorkState} */
export function emptyWorkState() {
  return {
    pendingTasks: [],
    missingInfo: [],
    nextSteps: [],
    calculations: [],
    lastUserMessage: null,
    lastAssistantIntent: null,
    leftOffSummary: null,
  };
}

/**
 * @param {unknown} raw
 * @returns {WorkState}
 */
export function normalizeWorkState(raw) {
  const base = emptyWorkState();
  if (!raw || typeof raw !== "object") return base;
  const o = /** @type {Record<string, any>} */ (raw);
  return {
    pendingTasks: Array.isArray(o.pendingTasks) ? o.pendingTasks.slice(-30) : [],
    missingInfo: Array.isArray(o.missingInfo) ? o.missingInfo.slice(-20) : [],
    nextSteps: Array.isArray(o.nextSteps) ? o.nextSteps.map(String).slice(-15) : [],
    calculations: Array.isArray(o.calculations) ? o.calculations.slice(-30) : [],
    lastUserMessage: o.lastUserMessage ? String(o.lastUserMessage).slice(0, 500) : null,
    lastAssistantIntent: o.lastAssistantIntent ? String(o.lastAssistantIntent) : null,
    leftOffSummary: o.leftOffSummary ? String(o.leftOffSummary).slice(0, 800) : null,
  };
}

/**
 * @param {string} userId
 * @param {Partial<AssistantMemory>} [init]
 * @returns {AssistantMemory}
 */
export function emptyMemory(userId, init = {}) {
  if (!userId) throw new Error("userId requis pour la mémoire assistant");
  return {
    userId,
    preferences: { ...init.preferences },
    confirmedFacts: { ...init.confirmedFacts },
    decisions: Array.isArray(init.decisions) ? [...init.decisions] : [],
    workState: normalizeWorkState(init.workState),
    disclaimer: MEMORY_DISCLAIMER,
    updatedAt: init.updatedAt || new Date().toISOString(),
  };
}

/**
 * Refuse tout merge si userId diverge (anti-leak).
 * @param {AssistantMemory} memory
 * @param {string} userId
 */
export function assertMemoryOwner(memory, userId) {
  if (!memory || memory.userId !== userId) {
    throw new Error("MEMORY_ISOLATION: refus de lire/écrire la mémoire d'un autre utilisateur");
  }
}

/**
 * Fusionne uniquement des faits confirmés explicitement (pas d'invention).
 * @param {AssistantMemory} memory
 * @param {string} userId
 * @param {Record<string, any>} facts
 * @returns {AssistantMemory}
 */
export function mergeConfirmedFacts(memory, userId, facts) {
  assertMemoryOwner(memory, userId);
  if (!facts || typeof facts !== "object") return memory;
  return {
    ...memory,
    confirmedFacts: { ...memory.confirmedFacts, ...facts },
    updatedAt: new Date().toISOString(),
  };
}

/**
 * @param {AssistantMemory} memory
 * @param {string} userId
 * @param {Record<string, any>} prefs
 */
export function mergePreferences(memory, userId, prefs) {
  assertMemoryOwner(memory, userId);
  return {
    ...memory,
    preferences: { ...memory.preferences, ...prefs },
    updatedAt: new Date().toISOString(),
  };
}

/**
 * @param {AssistantMemory} memory
 * @param {string} userId
 * @param {Partial<WorkState>} patch
 */
export function mergeWorkState(memory, userId, patch) {
  assertMemoryOwner(memory, userId);
  const cur = normalizeWorkState(memory.workState);
  return {
    ...memory,
    workState: normalizeWorkState({
      ...cur,
      ...patch,
      pendingTasks: patch.pendingTasks !== undefined ? patch.pendingTasks : cur.pendingTasks,
      missingInfo: patch.missingInfo !== undefined ? patch.missingInfo : cur.missingInfo,
      nextSteps: patch.nextSteps !== undefined ? patch.nextSteps : cur.nextSteps,
      calculations: patch.calculations !== undefined ? patch.calculations : cur.calculations,
    }),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Enregistre un calcul avec statut honnête — jamais EXECUTED sans executed=true.
 * @param {AssistantMemory} memory
 * @param {string} userId
 * @param {{ id: string, label: string, status: WorkConfidence, value?: any, executed?: boolean }} calc
 */
export function recordCalculation(memory, userId, calc) {
  assertMemoryOwner(memory, userId);
  const status = calc.executed === true ? "EXECUTED" : calc.status || "ESTIMATE";
  if (status === "EXECUTED" && calc.executed !== true) {
    throw new Error("MEMORY_INTEGRITY: refus de marquer EXECUTED sans executed=true");
  }
  const entry = {
    id: calc.id,
    label: calc.label,
    status,
    value: calc.value,
    executed: status === "EXECUTED",
    at: new Date().toISOString(),
  };
  const prev = normalizeWorkState(memory.workState).calculations.filter((c) => c.id !== entry.id);
  return mergeWorkState(memory, userId, { calculations: [...prev, entry].slice(-30) });
}

/**
 * @param {AssistantMemory} memory
 * @param {string} userId
 * @param {{ id: string, kind: string, label: string, verified?: boolean }} decision
 */
export function recordDecision(memory, userId, decision) {
  assertMemoryOwner(memory, userId);
  const entry = {
    id: decision.id,
    kind: decision.kind,
    label: decision.label,
    verified: !!decision.verified,
    at: new Date().toISOString(),
  };
  return {
    ...memory,
    decisions: [...memory.decisions, entry].slice(-50),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Correction / suppression d'un fait confirmé (droit rectification).
 * @param {AssistantMemory} memory
 * @param {string} userId
 * @param {string} key
 */
export function forgetFact(memory, userId, key) {
  assertMemoryOwner(memory, userId);
  const next = { ...memory.confirmedFacts };
  delete next[key];
  return { ...memory, confirmedFacts: next, updatedAt: new Date().toISOString() };
}

/** @param {AssistantMemory} memory @param {string} userId */
export function clearMemory(memory, userId) {
  assertMemoryOwner(memory, userId);
  return emptyMemory(userId);
}

/**
 * Contexte injecté dans le chat — uniquement faits confirmés de CET user.
 * @param {AssistantMemory | null | undefined} memory
 * @param {string} userId
 * @returns {Record<string, any>}
 */
export function memoryFactsForChat(memory, userId) {
  if (!memory) return {};
  assertMemoryOwner(memory, userId);
  return { ...memory.confirmedFacts };
}

/**
 * Dérive un work_state à partir d'une réponse chat — sans inventer d'exécution.
 * @param {AssistantMemory} memory
 * @param {string} userId
 * @param {{
 *   userMessage?: string,
 *   reply?: { intent?: string, confidence?: { status?: string }, questions?: string[], phase?: string, data?: any, pendingAction?: any, text?: string },
 *   chatState?: { pending?: any[] },
 * }} input
 */
export function applyChatTurnToMemory(memory, userId, input) {
  assertMemoryOwner(memory, userId);
  const reply = input.reply || {};
  const conf = reply.confidence?.status || "ESTIMATE";
  /** @type {{ field?: string, question: string }[]} */
  const missing = (reply.questions || []).map((q) => ({ question: String(q) }));
  /** @type {WorkTask[]} */
  const pendingTasks = [];
  if (reply.pendingAction) {
    pendingTasks.push({
      id: String(reply.pendingAction.id || `pending-${Date.now()}`),
      label: String(reply.pendingAction.label || reply.pendingAction.kind || "Action en attente"),
      status: "pending",
      note: "En attente de confirmation explicite — non exécuté",
      at: new Date().toISOString(),
    });
  }
  for (const p of input.chatState?.pending || []) {
    if (pendingTasks.some((t) => t.id === p.id)) continue;
    pendingTasks.push({
      id: String(p.id),
      label: String(p.label || p.kind || "Action"),
      status: "pending",
      note: "Non exécuté",
      at: new Date().toISOString(),
    });
  }
  const nextSteps = [];
  if (missing.length) nextSteps.push("Compléter les informations manquantes listées");
  if (pendingTasks.length) nextSteps.push("Confirmer ou annuler les actions en attente");
  if (conf === "MISSING_INFORMATION") nextSteps.push("Fournir les champs manquants avant un calcul définitif");

  let next = mergeWorkState(memory, userId, {
    missingInfo: missing,
    pendingTasks,
    nextSteps,
    lastUserMessage: input.userMessage ? String(input.userMessage).slice(0, 500) : memory.workState?.lastUserMessage,
    lastAssistantIntent: reply.intent || memory.workState?.lastAssistantIntent,
    leftOffSummary: buildLeftOffLine({
      intent: reply.intent,
      conf,
      missingCount: missing.length,
      pendingCount: pendingTasks.length,
      phase: reply.phase,
    }),
  });

  if (reply.data != null && reply.intent) {
    const status =
      conf === "CONFIRMED" ? "CONFIRMED" : conf === "MISSING_INFORMATION" ? "MISSING_INFORMATION" : "ESTIMATE";
    next = recordCalculation(next, userId, {
      id: `calc-${reply.intent}-${Date.now()}`,
      label: String(reply.intent),
      status,
      value: reply.data,
      executed: false,
    });
  }
  return next;
}

/**
 * @param {{ intent?: string, conf?: string, missingCount: number, pendingCount: number, phase?: string }} p
 */
function buildLeftOffLine(p) {
  const bits = [];
  if (p.intent) bits.push(`dernier sujet : ${p.intent}`);
  if (p.phase) bits.push(`phase : ${p.phase}`);
  if (p.conf) bits.push(`confiance : ${p.conf}`);
  if (p.missingCount) bits.push(`${p.missingCount} info(s) manquante(s)`);
  if (p.pendingCount) bits.push(`${p.pendingCount} action(s) non exécutée(s)`);
  if (!bits.length) return null;
  return `Reprise : ${bits.join(" · ")} (rien n'a été inventé ni marqué comme fait sans confirmation).`;
}

/**
 * Résumé non inventé pour reconnect (pas de hallucination).
 * @param {AssistantMemory} memory
 * @param {string} userId
 */
export function memoryReconnectSummary(memory, userId) {
  assertMemoryOwner(memory, userId);
  const factKeys = Object.keys(memory.confirmedFacts || {});
  const decisions = memory.decisions || [];
  const ws = normalizeWorkState(memory.workState);
  const parts = [];
  if (factKeys.length) parts.push(`${factKeys.length} fait(s) confirmé(s)`);
  if (decisions.length) {
    const verified = decisions.filter((d) => d.verified).length;
    const pendingDec = decisions.length - verified;
    parts.push(`${verified} décision(s) vérifiée(s)`);
    if (pendingDec > 0) parts.push(`${pendingDec} décision(s) non vérifiée(s)`);
  }
  if (ws.pendingTasks.filter((t) => t.status !== "done").length) {
    parts.push(`${ws.pendingTasks.filter((t) => t.status !== "done").length} tâche(s) en cours / en attente`);
  }
  if (ws.missingInfo.length) parts.push(`${ws.missingInfo.length} info(s) manquante(s)`);
  if (ws.calculations.length) {
    const exec = ws.calculations.filter((c) => c.status === "EXECUTED").length;
    const est = ws.calculations.filter((c) => c.status === "ESTIMATE").length;
    if (exec) parts.push(`${exec} calcul(s) exécuté(s)`);
    if (est) parts.push(`${est} estimation(s) (non exécutées)`);
  }
  if (ws.leftOffSummary) parts.push(ws.leftOffSummary);
  if (!parts.length) {
    return `Aucune mémoire confirmée pour ce compte. ${MEMORY_DISCLAIMER}`;
  }
  return `Où tu en étais : ${parts.join(" · ")}. ${MEMORY_DISCLAIMER}`;
}

/**
 * Sérialisation stockage (Supabase row).
 * @param {AssistantMemory} memory
 */
export function memoryToRow(memory) {
  return {
    user_id: memory.userId,
    preferences: memory.preferences,
    confirmed_facts: memory.confirmedFacts,
    decisions: memory.decisions,
    work_state: normalizeWorkState(memory.workState),
    disclaimer: MEMORY_DISCLAIMER,
    updated_at: new Date().toISOString(),
  };
}

/**
 * @param {any} row
 * @param {string} expectedUserId
 * @returns {AssistantMemory}
 */
export function memoryFromRow(row, expectedUserId) {
  if (!row) return emptyMemory(expectedUserId);
  if (row.user_id !== expectedUserId) {
    throw new Error("MEMORY_ISOLATION: row user_id mismatch");
  }
  const legacyWs = row.preferences?.workState;
  return emptyMemory(expectedUserId, {
    preferences: row.preferences || {},
    confirmedFacts: row.confirmed_facts || {},
    decisions: Array.isArray(row.decisions) ? row.decisions : [],
    workState: row.work_state || legacyWs || emptyWorkState(),
    updatedAt: row.updated_at,
  });
}
