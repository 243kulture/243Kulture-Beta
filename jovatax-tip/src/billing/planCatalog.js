// @ts-check
/**
 * Source de vérité unique — droits, quotas, personnalisation, actions, Mollie.
 * L'UI lit ce catalogue ; l'enforcement réel est serveur (RPC / Edge / RLS).
 */

/** @typedef {"essentiel"|"standard"|"standard_plus"|"pro_69"|"pro_plus"|"entreprise"} PlanId */

/** @type {PlanId[]} */
export const PLAN_ORDER = ["essentiel", "standard", "standard_plus", "pro_69", "pro_plus", "entreprise"];

/**
 * Alias legacy DB / tests + grille produit v2.
 * tip `pro_plus` (119) ≈ Business 109 ; `pro_69` = Pro ; `entreprise` = 199.
 */
const PLAN_ALIASES = /** @type {Record<string, PlanId>} */ ({
  premium: "standard_plus",
  free: "essentiel",
  starter: "standard",
  starter_8: "standard",
  plus_29: "standard_plus",
  "standard-plus": "standard_plus",
  "pro-plus": "pro_plus",
  /** legacy « pro » sans détail → Business tip (pro_plus) pour ne pas casser grants existants */
  pro: "pro_plus",
  business: "pro_plus",
  business_109: "pro_plus",
  enterprise: "entreprise",
  "entreprise-199": "entreprise",
  entreprise_199: "entreprise",
});

/**
 * @param {string | null | undefined} plan
 * @returns {PlanId}
 */
export function normalizePlan(plan) {
  if (!plan) return "essentiel";
  const raw = String(plan).trim().toLowerCase();
  if (PLAN_ALIASES[raw]) return PLAN_ALIASES[raw];
  if (PLAN_ORDER.includes(/** @type {PlanId} */ (raw))) return /** @type {PlanId} */ (raw);
  return "essentiel";
}

/**
 * @param {string | null | undefined} plan
 * @param {PlanId} min
 */
export function planAtLeast(plan, min) {
  return PLAN_ORDER.indexOf(normalizePlan(plan)) >= PLAN_ORDER.indexOf(min);
}

/** Fenêtre glissante partagée (secondes). */
export const AI_QUOTA_WINDOW_SECONDS = 5 * 60 * 60;

/**
 * Sources autorisées pour un plan payant (sinon → essentiel).
 * `demo_toggle` n'active jamais un plan payant en persistance.
 * `stripe` prévu (préféré produit) — même enforcement serveur que mollie ; pas de live sans flag.
 */
export const PAID_PLAN_SOURCES = new Set(["mollie", "stripe", "admin"]);

/**
 * IDs Mollie — HUMAN doit créer produits/prix dans le dashboard Mollie.
 * Ne jamais inventer d'activation Premium sans paiement réel.
 */
export const MOLLIE_PRICE_PLACEHOLDERS = {
  standard: {
    amount: "8.99",
    currency: "EUR",
    productId: "HUMAN_CREATE_MOLLIE_PRODUCT_STANDARD",
    priceId: "HUMAN_CREATE_MOLLIE_PRICE_STANDARD_899",
    description: "Jovatax Standard — mensuel",
  },
  standard_plus: {
    amount: "29.00",
    currency: "EUR",
    productId: "HUMAN_CREATE_MOLLIE_PRODUCT_STANDARD_PLUS",
    priceId: "HUMAN_CREATE_MOLLIE_PRICE_STANDARD_PLUS_2900",
    description: "Jovatax Standard Plus — mensuel",
  },
  pro_69: {
    amount: "69.00",
    currency: "EUR",
    productId: "HUMAN_CREATE_MOLLIE_PRODUCT_PRO_69",
    priceId: "HUMAN_CREATE_MOLLIE_PRICE_PRO_6900",
    description: "Jovatax Pro — mensuel",
  },
  pro_plus: {
    amount: "119.00",
    currency: "EUR",
    productId: "HUMAN_CREATE_MOLLIE_PRODUCT_PRO_PLUS",
    priceId: "HUMAN_CREATE_MOLLIE_PRICE_PRO_PLUS_11900",
    description: "Jovatax Business (Pro+ tip) — mensuel",
  },
  entreprise: {
    amount: "199.00",
    currency: "EUR",
    productId: "HUMAN_CREATE_MOLLIE_PRODUCT_ENTREPRISE",
    priceId: "HUMAN_CREATE_MOLLIE_PRICE_ENTREPRISE_19900",
    description: "Jovatax Entreprise — mensuel",
  },
};

/** @type {Record<string, PlanId>} */
export const MOLLIE_AMOUNT_TO_PLAN = {
  "8.99": "standard",
  "29.00": "standard_plus",
  "69.00": "pro_69",
  "109.00": "pro_plus",
  "119.00": "pro_plus",
  "199.00": "entreprise",
};

/**
 * @typedef {Object} PlanDefinition
 * @property {PlanId} id
 * @property {string} nom
 * @property {number} prix
 * @property {string} tagline
 * @property {string[]} avantages
 * @property {number | null} aiExchangeLimit  null = pas de quota artificiel (Pro+)
 * @property {number} aiWindowSeconds
 * @property {"none"|"limited"|"light"|"full"|"advanced"} personalization
 * @property {boolean} autonomousFinancialOps
 * @property {boolean} extendedDelegation
 * @property {boolean} reportsDownload
 * @property {boolean} paymentReminders
 * @property {boolean} paymentTracking
 * @property {boolean} accountantExchanges
 * @property {string[]} modules
 * @property {string[]} allowedActions
 * @property {string[]} confirmRequiredActions
 * @property {number | null} docGenLimitPerDay
 * @property {string} escalateComplexTo
 */

/** @type {Record<PlanId, PlanDefinition>} */
export const PLAN_CATALOG = {
  essentiel: {
    id: "essentiel",
    nom: "Essentiel",
    prix: 0,
    tagline: "Conseils simples — idéal pour démarrer",
    avantages: [
      "Jusqu'à 10 échanges IA / 5 h",
      "Conseils fiscaux simples (moteurs Jovatax)",
      "Personnalisation limitée",
      "Pas d'opérations financières autonomes",
      "Cas complexes → upgrade ou rendez-vous Jovatax",
    ],
    aiExchangeLimit: 10,
    aiWindowSeconds: AI_QUOTA_WINDOW_SECONDS,
    personalization: "limited",
    autonomousFinancialOps: false,
    extendedDelegation: false,
    reportsDownload: false,
    paymentReminders: false,
    paymentTracking: false,
    accountantExchanges: false,
    modules: ["dashboard", "factures_basic", "depenses_basic", "assistant_basic", "echeances"],
    allowedActions: ["ask", "estimate", "explain", "open_module"],
    confirmRequiredActions: ["save_profile", "remind_invoice", "create_invoice", "archive_expense", "send_peppol", "start_payment", "delete_data"],
    docGenLimitPerDay: 0,
    escalateComplexTo: "upgrade_or_appointment",
  },
  standard: {
    id: "standard",
    nom: "Standard",
    prix: 8.99,
    tagline: "Fiscal / compta simple + compréhension factures",
    avantages: [
      "Jusqu'à 25 échanges IA / 5 h",
      "Légère personnalisation depuis le profil",
      "Compréhension factures / dépenses",
      "RDV si dossier complexe",
      "Pas de délégation autonome étendue",
    ],
    aiExchangeLimit: 25,
    aiWindowSeconds: AI_QUOTA_WINDOW_SECONDS,
    personalization: "light",
    autonomousFinancialOps: false,
    extendedDelegation: false,
    reportsDownload: false,
    paymentReminders: false,
    paymentTracking: false,
    accountantExchanges: false,
    modules: ["dashboard", "factures", "depenses", "clients_basic", "assistant_basic", "echeances", "invoice_understanding"],
    allowedActions: ["ask", "estimate", "explain", "open_module", "save_profile", "analyze_invoice"],
    confirmRequiredActions: ["save_profile", "remind_invoice", "create_invoice", "archive_expense", "send_peppol", "start_payment", "delete_data"],
    docGenLimitPerDay: 2,
    escalateComplexTo: "appointment",
  },
  standard_plus: {
    id: "standard_plus",
    nom: "Standard Plus",
    prix: 29,
    tagline: "Assistant personnalisé + données comptables autorisées",
    avantages: [
      "Assistant personnalisé sur données autorisées",
      "Facturation / dépenses / clients / docs élargis",
      "Calculs moteurs + aide préparation obligations",
      "Rappels et propositions d'action personnalisées",
      "Rapports quand disponibles",
      "Confirmation avant actions sensibles / financières",
      "Limites techniques honnêtes (pas de LLM cloud en bêta)",
    ],
    aiExchangeLimit: 80,
    aiWindowSeconds: AI_QUOTA_WINDOW_SECONDS,
    personalization: "full",
    autonomousFinancialOps: false,
    extendedDelegation: false,
    reportsDownload: true,
    paymentReminders: false,
    paymentTracking: false,
    accountantExchanges: false,
    modules: [
      "dashboard",
      "factures",
      "depenses",
      "clients",
      "documents",
      "assistant_premium",
      "simulations",
      "advisor_full",
      "ipp_detail",
      "reports_basic",
      "reminders_proposals",
    ],
    allowedActions: [
      "ask",
      "estimate",
      "explain",
      "open_module",
      "save_profile",
      "analyze_invoice",
      "autonomy_scan",
      "propose_action",
      "generate_report",
    ],
    confirmRequiredActions: [
      "save_profile",
      "remind_invoice",
      "create_invoice",
      "archive_expense",
      "send_peppol",
      "start_payment",
      "delete_data",
      "issue_invoice",
      "cancel_invoice",
      "change_fiscal_data",
    ],
    docGenLimitPerDay: 10,
    escalateComplexTo: "confirm_then_act",
  },
  pro_69: {
    id: "pro_69",
    nom: "Pro",
    prix: 69,
    tagline: "Analyse budgétaire, autonomie élargie, validation manuelle",
    avantages: [
      "Analyse budgétaire (profondeur Pro)",
      "Crédits IA élevés",
      "Autonomie élargie + mode confiance",
      "Rapports de base",
      "Toujours validation manuelle sauf confiance whitelist",
      "Ne remplace pas un conseiller fiscal ou un comptable",
    ],
    aiExchangeLimit: 120,
    aiWindowSeconds: AI_QUOTA_WINDOW_SECONDS,
    personalization: "full",
    autonomousFinancialOps: false,
    extendedDelegation: false,
    reportsDownload: true,
    paymentReminders: false,
    paymentTracking: false,
    accountantExchanges: false,
    modules: [
      "dashboard",
      "factures",
      "depenses",
      "clients",
      "documents",
      "assistant_premium",
      "simulations",
      "advisor_full",
      "ipp_detail",
      "reports_basic",
      "budget_analysis",
      "reminders_proposals",
    ],
    allowedActions: [
      "ask",
      "estimate",
      "explain",
      "open_module",
      "save_profile",
      "analyze_invoice",
      "autonomy_scan",
      "propose_action",
      "generate_report",
      "budget_analysis",
    ],
    confirmRequiredActions: [
      "save_profile",
      "remind_invoice",
      "create_invoice",
      "archive_expense",
      "send_peppol",
      "start_payment",
      "delete_data",
      "issue_invoice",
      "cancel_invoice",
      "change_fiscal_data",
    ],
    docGenLimitPerDay: 20,
    escalateComplexTo: "confirm_then_act",
  },
  pro_plus: {
    id: "pro_plus",
    nom: "Business",
    prix: 119,
    tagline: "Autonomie contrôlée, rapports, relances et suivi paiements réels",
    avantages: [
      "Analyse budgétaire approfondie (Business)",
      "Pas de quota chat artificiel (fair use + anti-abus)",
      "Assistant personnel sur données autorisées",
      "Analyses moteur avancées + téléchargement Excel/PDF",
      "Relances clients + suivi paiements (sources connectées réelles uniquement)",
      "Notifications + échanges comptable (limites contractuelles)",
      "Délégation temporaire (ex. 1 h) avec journal et révocation",
    ],
    aiExchangeLimit: null,
    aiWindowSeconds: AI_QUOTA_WINDOW_SECONDS,
    personalization: "advanced",
    autonomousFinancialOps: true,
    extendedDelegation: true,
    reportsDownload: true,
    paymentReminders: true,
    paymentTracking: true,
    accountantExchanges: true,
    modules: [
      "dashboard",
      "factures",
      "depenses",
      "clients",
      "documents",
      "assistant_premium",
      "simulations",
      "advisor_full",
      "ipp_detail",
      "reports_excel_pdf",
      "budget_analysis",
      "payment_reminders",
      "payment_tracking",
      "delegation",
      "accountant_exchange",
      "notifications",
      "light_crm_pipeline",
    ],
    allowedActions: [
      "ask",
      "estimate",
      "explain",
      "open_module",
      "save_profile",
      "analyze_invoice",
      "autonomy_scan",
      "propose_action",
      "generate_report",
      "budget_analysis",
      "send_payment_reminder",
      "track_payment",
      "delegate_autonomy",
      "accountant_message",
      "light_crm",
    ],
    confirmRequiredActions: [
      "start_payment",
      "send_peppol",
      "delete_data",
      "issue_invoice",
      "cancel_invoice",
      "change_fiscal_data",
      "tax_filing",
      "change_bank_details",
      "sign_contract",
      "exceptional_communication",
      "irreversible_financial",
    ],
    docGenLimitPerDay: 50,
    escalateComplexTo: "delegation_or_confirm",
  },
  entreprise: {
    id: "entreprise",
    nom: "Entreprise",
    prix: 199,
    tagline: "Analyse budgétaire max, multi-dossiers, pack comptable",
    avantages: [
      "Analyse budgétaire complète (périodes + pack comptable)",
      "Tout Business, volume et profondeur max",
      "Pack préparation échange comptable",
      "Ne remplace jamais un conseiller fiscal ou un comptable",
    ],
    aiExchangeLimit: null,
    aiWindowSeconds: AI_QUOTA_WINDOW_SECONDS,
    personalization: "advanced",
    autonomousFinancialOps: true,
    extendedDelegation: true,
    reportsDownload: true,
    paymentReminders: true,
    paymentTracking: true,
    accountantExchanges: true,
    modules: [
      "dashboard",
      "factures",
      "depenses",
      "clients",
      "documents",
      "assistant_premium",
      "simulations",
      "advisor_full",
      "ipp_detail",
      "reports_excel_pdf",
      "budget_analysis",
      "payment_reminders",
      "payment_tracking",
      "delegation",
      "accountant_exchange",
      "notifications",
      "multi_dossier",
      "light_crm_pipeline",
    ],
    allowedActions: [
      "ask",
      "estimate",
      "explain",
      "open_module",
      "save_profile",
      "analyze_invoice",
      "autonomy_scan",
      "propose_action",
      "generate_report",
      "budget_analysis",
      "send_payment_reminder",
      "track_payment",
      "delegate_autonomy",
      "accountant_message",
      "light_crm",
    ],
    confirmRequiredActions: [
      "start_payment",
      "send_peppol",
      "delete_data",
      "issue_invoice",
      "cancel_invoice",
      "change_fiscal_data",
      "tax_filing",
      "change_bank_details",
      "sign_contract",
      "exceptional_communication",
      "irreversible_financial",
    ],
    docGenLimitPerDay: 100,
    escalateComplexTo: "delegation_or_confirm",
  },
};

/** Features → plans minimum (aligné moteur + UI). */
export const FEATURE_MIN_PLAN = /** @type {const} */ ({
  dashboard_estimate: "essentiel",
  jovatax_check: "essentiel",
  assistant_basic: "essentiel",
  assistant_memory: "essentiel",
  advisor_alerts: "essentiel",
  invoice_understanding: "standard",
  light_personalization: "standard",
  assistant_premium: "standard_plus",
  advisor_full: "standard_plus",
  simulations: "standard_plus",
  ipp_detail: "standard_plus",
  isoc_pme_estimate: "essentiel",
  assistant_deep_memory: "standard_plus",
  sector_adaptation: "standard",
  reports_basic: "standard_plus",
  /** Analyse budgétaire : Pro 69 et au-dessus (pas Free/Starter/Plus). */
  budget_analysis: "pro_69",
  reports_excel_pdf: "pro_plus",
  payment_reminders: "pro_plus",
  payment_tracking: "pro_plus",
  delegation: "pro_plus",
  accountant_exchange: "pro_plus",
  autonomous_financial: "pro_plus",
  /** Devis / signature — Free/Starter = accept simple ; Plus = canvas ; Pro+ = trail+convert+relances. */
  quote_create: "essentiel",
  quote_simple_accept: "essentiel",
  quote_canvas_signature: "standard_plus",
  quote_hash_trail: "pro_69",
  quote_convert_invoice: "pro_69",
  quote_reminders: "pro_69",
  /** Light CRM pipeline (lead→devis→signed→invoice) — Business/Entreprise only. Pas stock/POS/paie. */
  light_crm_pipeline: "pro_plus",
});

/**
 * @param {string | null | undefined} plan
 * @param {keyof typeof FEATURE_MIN_PLAN} feature
 */
export function catalogCanUse(plan, feature) {
  const min = FEATURE_MIN_PLAN[feature];
  if (!min) return false;
  return planAtLeast(plan, min);
}

/** @param {string | null | undefined} plan */
export function getPlanDef(plan) {
  return PLAN_CATALOG[normalizePlan(plan)];
}

/** @param {string | null | undefined} plan */
export function aiQuotaLimit(plan) {
  return getPlanDef(plan).aiExchangeLimit;
}

/** Abonnements failed/cancelled/expired → droits essentiels uniquement. */
export const RESTRICTED_SUB_STATUSES = new Set(["failed", "canceled", "cancelled", "expired", "inactive", "past_due"]);

/**
 * @param {{ plan?: string, plan_source?: string, subscription_status?: string | null }} row
 * @returns {PlanId}
 */
export function resolveEffectivePlan(row) {
  const source = row?.plan_source || "default";
  const sub = row?.subscription_status;
  // Admin grant survit aux statuts sub restreints (aligné RPC jovatax_effective_plan).
  if (source !== "admin" && sub && RESTRICTED_SUB_STATUSES.has(sub) && sub !== "inactive") {
    if (["past_due", "expired", "cancelled", "canceled", "failed"].includes(sub)) {
      return "essentiel";
    }
  }
  const plan = normalizePlan(row?.plan);
  if (plan === "essentiel") return "essentiel";
  if (!PAID_PLAN_SOURCES.has(source)) return "essentiel";
  if (sub === "inactive" && source !== "admin") {
    // webhook inactive sans paid → essentiel (admin override ok)
    return "essentiel";
  }
  return plan;
}

/** @param {PlanId} planId */
export function mollieCheckoutAmount(planId) {
  const id = normalizePlan(planId);
  if (id === "essentiel") return null;
  return (
    MOLLIE_PRICE_PLACEHOLDERS[
      /** @type {"standard"|"standard_plus"|"pro_69"|"pro_plus"|"entreprise"} */ (id)
    ] || null
  );
}
