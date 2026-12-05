// @ts-check
/**
 * Plan-gated conversational depth for personalized fiscal situations.
 * Higher plan → more adaptive memory/depth (ChatGPT-like); Free stays shallow.
 * Tip-safe: never invent expertise; engines keep ESTIMATE / ACCOUNTANT_REQUIRED honesty.
 *
 * Pricing v2 (prefs): free → starter(8) → plus(29) → pro(69) → business(109).
 * Legacy tip plans essentiel/premium map into this scale.
 */

/** @typedef {"free"|"starter"|"plus"|"pro"|"business"|"essentiel"|"premium"} PlanId */

/**
 * @typedef {Object} ConversationDepth
 * @property {PlanId} plan
 * @property {number} rank                 0=free … 4=business
 * @property {number} memoryTurns          how many prior turns to weave in
 * @property {number} situationFactsMax    entity/status/sector facts to keep active
 * @property {number} followUpQuestionsMax
 * @property {boolean} sectorAdaptation
 * @property {boolean} multiEntityCompare
 * @property {boolean} deepReformExplain    year-gated reform narration depth
 * @property {boolean} chatGptLikeTone      natural multi-turn (still engine-grounded)
 * @property {string} labelFr
 */

/** @type {Record<string, number>} */
const PLAN_RANK = {
  free: 0,
  essentiel: 0,
  starter: 1,
  plus: 2,
  premium: 2,
  pro: 3,
  business: 4,
};

/**
 * @param {PlanId|string|null|undefined} plan
 * @returns {ConversationDepth}
 */
export function resolveConversationDepth(plan) {
  const raw = (plan || "free").toLowerCase();
  const rank = PLAN_RANK[raw] ?? 0;
  /** @type {PlanId} */
  const normalized =
    raw === "essentiel" ? "free"
      : raw === "premium" ? "plus"
        : (PLAN_RANK[raw] != null ? /** @type {PlanId} */ (raw) : "free");

  if (rank <= 0) {
    return {
      plan: normalized,
      rank: 0,
      memoryTurns: 1,
      situationFactsMax: 2,
      followUpQuestionsMax: 1,
      sectorAdaptation: false,
      multiEntityCompare: false,
      deepReformExplain: false,
      chatGptLikeTone: false,
      labelFr: "Free — réponses courtes, peu de mémoire de situation",
    };
  }
  if (rank === 1) {
    return {
      plan: normalized,
      rank: 1,
      memoryTurns: 3,
      situationFactsMax: 4,
      followUpQuestionsMax: 2,
      sectorAdaptation: true,
      multiEntityCompare: false,
      deepReformExplain: false,
      chatGptLikeTone: false,
      labelFr: "Starter — mémoire légère + adaptation statut de base",
    };
  }
  if (rank === 2) {
    return {
      plan: normalized,
      rank: 2,
      memoryTurns: 6,
      situationFactsMax: 8,
      followUpQuestionsMax: 3,
      sectorAdaptation: true,
      multiEntityCompare: false,
      deepReformExplain: true,
      chatGptLikeTone: true,
      labelFr: "Plus — mémoire conversationnelle + réforme année / statut",
    };
  }
  if (rank === 3) {
    return {
      plan: normalized,
      rank: 3,
      memoryTurns: 12,
      situationFactsMax: 12,
      followUpQuestionsMax: 4,
      sectorAdaptation: true,
      multiEntityCompare: true,
      deepReformExplain: true,
      chatGptLikeTone: true,
      labelFr: "Pro — mémoire profonde + comparaison formes / PME",
    };
  }
  return {
    plan: normalized,
    rank: 4,
    memoryTurns: 24,
    situationFactsMax: 20,
    followUpQuestionsMax: 5,
    sectorAdaptation: true,
    multiEntityCompare: true,
    deepReformExplain: true,
    chatGptLikeTone: true,
    labelFr: "Business — profondeur max, toujours ancrée moteurs (pas d'expertise inventée)",
  };
}

/**
 * Build a tip-safe situation snapshot for chat/engines (no corpus filenames).
 * Depth truncates how many facts are kept active.
 *
 * @param {{
 *   legalForm?: string|null,
 *   taxpayerType?: string|null,
 *   sector?: string|null,
 *   householdStatus?: string|null,
 *   plan?: string|null,
 *   role?: string|null,
 *   taxYear?: number|null,
 *   extra?: Record<string, string|number|boolean|null|undefined>,
 * }} situation
 * @param {PlanId|string|null|undefined} plan
 */
export function buildPersonalizedSituation(situation, plan) {
  const depth = resolveConversationDepth(plan || situation.plan);
  /** @type {Record<string, string|number|boolean>} */
  const facts = {};
  const put = (k, v) => {
    if (v === undefined || v === null || v === "") return;
    if (Object.keys(facts).length >= depth.situationFactsMax) return;
    facts[k] = v;
  };
  put("legalForm", situation.legalForm || undefined);
  put("taxpayerType", situation.taxpayerType || undefined);
  if (depth.sectorAdaptation) put("sector", situation.sector || undefined);
  put("householdStatus", situation.householdStatus || undefined);
  put("role", situation.role || undefined);
  put("taxYear", situation.taxYear || undefined);
  if (situation.extra) {
    for (const [k, v] of Object.entries(situation.extra)) put(k, v === null ? undefined : v);
  }
  return {
    depth,
    facts,
    honesty: {
      enginesValidate: true,
      noFakeExpertise: true,
      statusesPreserved: ["ESTIMATE", "MISSING_INFORMATION", "ACCOUNTANT_REQUIRED", "RULE_CONFLICT", "CONFIRMED"],
    },
  };
}

/**
 * How many missing/follow-up questions to surface in chat for this plan.
 * @param {PlanId|string|null|undefined} plan
 * @param {number} available
 */
export function cappedFollowUps(plan, available) {
  const d = resolveConversationDepth(plan);
  return Math.max(0, Math.min(available, d.followUpQuestionsMax));
}