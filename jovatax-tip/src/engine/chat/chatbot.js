// @ts-check
import { detectIntent, extractAmounts, extractFacts, extractVatRate, extractVatBase } from "./intent.js";
import { sanitize } from "./sanitizer.js";
import * as C from "./composer.js";
import {
  detectOutOfScope,
  fieldToModuleAction,
  guidedSuggestions,
  resolveAssistantProfile,
  BETA_CAN_ANSWER,
} from "./suggestions.js";
import { estimateAnnualTax, analyzeExpense, marginalBurden, computeDashboard } from "../taxEngine.js";
import { classifyPurchase, detectCategory } from "../engines/accountingEngine.js";
import { nextVatDeadline, splitGross } from "../engines/vatEngine.js";
import { prepareDraftJournalEntry } from "../engines/draftJournal.js";
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";
import { simulatePurchase } from "../simulationEngine.js";
import { computeNetDisponible } from "../netDisponible.js";
import { canUse, engineOptions } from "../premium.js";
import { setField, PROFILE_FIELDS, has, missingFor, getValue } from "../profile.js";
import { deriveActionPhase, verifyExecutedAction, requiresExplicitConfirm } from "./actionPhases.js";
import { memoryFactsForChat } from "./assistantMemory.js";
import { runPremiumAutonomyScan } from "./premiumAutonomy.js";
import { runSecuredTool, SECURED_TOOL_NAMES } from "./securedTools.js";
import { bindAmounts, engineRunsFromResult } from "./amountBinder.js";

/**
 * @typedef {Object} PendingAction
 * @property {string} id
 * @property {"save_profile"|"remind_invoice"|"create_invoice"|"send_peppol"|"start_payment"|"archive_expense"|"delete_data"} kind
 * @property {string} label       What will happen, shown to the user before confirming.
 * @property {any} payload
 *
 * @typedef {Object} ChatAction
 * @property {"complete_field"|"open_module"|"ask"} kind
 * @property {string} label
 * @property {Record<string, any>} payload
 *
 * @typedef {Object} ChatState
 * @property {import("../profile.js").TaxProfile} profile
 * @property {"essentiel"|"standard"|"standard_plus"|"pro_plus"|"premium"} plan
 * @property {any} [app]           App data: { factures, depenses, today, currentDocument }
 * @property {any} [last]          Last engine result (for "pourquoi ?").
 * @property {{ revenue: number, expenses: number }} [lastEstimate]
 * @property {PendingAction[]} pending
 * @property {string} [primarySituation]
 * @property {Record<string, boolean>} [modules]
 * @property {string[]} [secondarySituations]
 * @property {number} [nombreBiens]
 * @property {string} [userId]
 * @property {import("./assistantMemory.js").AssistantMemory} [memory]
 *
 * @typedef {Object} ChatReply
 * @property {string} text
 * @property {import("./intent.js").Intent} intent
 * @property {any} data
 * @property {{ status: string, message: string, reasons: any[] }|null} confidence
 * @property {string[]} questions
 * @property {PendingAction|null} pendingAction
 * @property {boolean} [premiumRequired]
 * @property {ChatAction[]} [actions]
 * @property {boolean} [outOfScope]
 * @property {string[]} [scopeList]
 * @property {import("./actionPhases.js").ActionPhase} [phase]
 * @property {boolean} [blocked]
 */

const VALUE_LABELS = {
  marie: "marié(e)", cohabitant_legal: "cohabitant(e) légal(e)", isole: "isolé(e)", independant: "indépendant(e)",
  profession_liberale: "profession libérale", salarie: "salarié(e)", dirigeant: "dirigeant(e) d'entreprise",
};

const CONF = {
  missing: () => ({ status: "MISSING_INFORMATION", message: "Il manque une information.", reasons: [] }),
  estimate: (reason) => ({
    status: "ESTIMATE",
    message: "Estimation.",
    reasons: reason ? [{ status: "ESTIMATE", reason }] : [],
  }),
  confirmed: () => ({ status: "CONFIRMED", message: "Calcul basé sur les informations disponibles.", reasons: [] }),
  accountant: (reason) => ({
    status: "ACCOUNTANT_REQUIRED",
    message: "Validation comptable / administrative requise.",
    reasons: reason ? [{ status: "ACCOUNTANT_REQUIRED", reason }] : [],
  }),
};

/**
 * Phase 1 : au plus 1 clarification + 1 CTA module quand infos manquantes.
 * @param {ChatReply} reply
 */
function limitMissingClarifications(reply) {
  if (reply.confidence?.status !== "MISSING_INFORMATION") return reply;
  reply.questions = (reply.questions || []).slice(0, 1);
  const ctas = (reply.actions || []).filter((a) => a.kind === "open_module" || a.kind === "complete_field");
  const other = (reply.actions || []).filter((a) => a.kind !== "open_module" && a.kind !== "complete_field");
  reply.actions = [...ctas.slice(0, 1), ...other].slice(0, 3);
  return reply;
}

/**
 * Calcul TVA simple via moteurs existants (splitGross / taux belges) — pas de FAQ.
 * @param {{ amount: number, rate: number, base: "ht"|"ttc" }} input
 */
function runVatSimpleCalc(input) {
  const run = createRun("VATEngine.simpleCalc", input, {});
  const belgian = run.rule("VAT_TAUX_BELGES");
  const rate = [0, 6, 12, 21].includes(input.rate) ? input.rate : belgian.standard;
  if (![0, 6, 12, 21].includes(input.rate)) {
    run.raise("ACCOUNTANT_REQUIRED", `Taux ${input.rate} % inhabituel — vérifier avec un comptable.`);
  }
  let ht;
  let tva;
  let ttc;
  if (input.base === "ttc") {
    const split = splitGross(input.amount, rate);
    ht = split.ht;
    tva = split.tva;
    ttc = round2(input.amount);
    run.step("Base TVAC", ttc);
    run.step("Hors TVA", ht);
    run.step("TVA", tva);
  } else {
    ht = round2(input.amount);
    tva = round2(ht * (rate / 100));
    ttc = round2(ht + tva);
    run.step("Base HTVA", ht);
    run.step("TVA", tva);
    run.step("TVAC", ttc);
  }
  return run.finish({ ht, tva, ttc, rate, base: input.base, amount: input.amount });
}

let actionCounter = 0;
const newAction = (kind, label, payload) => ({ id: `act-${++actionCounter}`, kind, label, payload });

/** @param {Partial<ChatState>} [init] @returns {ChatState} */
export function createChatState(init = {}) {
  return { profile: {}, plan: "essentiel", pending: [], ...init };
}

/**
 * Applique les faits confirmés en mémoire (CET user uniquement) sur le profil de calcul.
 * Ne crée jamais de souvenirs inventés.
 * @param {import("../profile.js").TaxProfile} profile
 * @param {import("./assistantMemory.js").AssistantMemory | null | undefined} memory
 * @param {string} [userId]
 */
function profileWithMemory(profile, memory, userId) {
  if (!memory || !userId) return profile;
  try {
    const facts = memoryFactsForChat(memory, userId);
    return Object.entries(facts).reduce(
      (p, [k, v]) => setField(p, k, v, { source: "assistant_memory", confidence: "CONFIRMED" }),
      profile
    );
  } catch {
    return profile;
  }
}

function withStatus(text, res) {
  return res ? `${text}\n\n${C.statusLine(res.confidence)}` : text;
}

function questionsFrom(res, profile) {
  return (res?.missingInformation || []).filter((m) => !has(profile, m.field)).slice(0, 2).map((m) => m.question);
}

/** @param {any} res @param {import("../profile.js").TaxProfile} profile @returns {import("./chatbot.js").ChatAction[]} */
function actionsFromMissing(res, profile) {
  const missing = (res?.missingInformation || []).filter((m) => m.field && !has(profile, m.field)).slice(0, 2);
  return missing.map((m) => {
    const mod = fieldToModuleAction(m.field);
    return {
      kind: /** @type {const} */ ("complete_field"),
      label: `Compléter : ${PROFILE_FIELDS[m.field]?.label || mod.label}`,
      payload: { field: m.field, question: m.question, module: mod.module },
    };
  });
}

function profileProposal(facts, state) {
  const entries = Object.entries(facts).filter(([k, v]) => state.profile[k]?.value !== v);
  if (!entries.length) return null;
  const label = entries.map(([k, v]) => `${PROFILE_FIELDS[k]?.label || k} : ${VALUE_LABELS[v] ?? v}`).join(", ");
  return newAction("save_profile", `Enregistrer dans ton profil — ${label}`, Object.fromEntries(entries));
}

/** @param {ChatState} state */
export function assistantProfileFor(state) {
  return resolveAssistantProfile({
    primarySituation: state.primarySituation,
    modules: state.modules,
    secondarySituations: state.secondarySituations,
    taxpayerType: getValue(state.profile, "activity.taxpayerType"),
    nombreBiens: state.nombreBiens,
  });
}

/** @param {ChatState} state */
export function suggestionsForState(state) {
  return guidedSuggestions(assistantProfileFor(state));
}

/**
 * Chat pipeline: intent → context → engine → structured result → explanation.
 * The engines compute; this layer only phrases, asks and proposes.
 * @param {string} message
 * @param {ChatState} state
 * @returns {{ reply: ChatReply, state: ChatState }}
 */
/**
 * Detecte un appel d'outil sécurisé explicite : « outil:nom » ou « /tool nom ».
 * @param {string} message
 */
function parseSecuredToolCall(message) {
  const m = String(message || "").trim().match(/^(?:outil|tool|\/tool)\s*[:\s]\s*([a-z0-9_]+)\b/i);
  if (!m) return null;
  return m[1].toLowerCase();
}

export function respond(message, state) {
  const toolName = parseSecuredToolCall(message);
  if (toolName) {
    // A1/A2 : runtime lecture seule + contexte user pour isolation
    const toolResult = runSecuredTool(state, toolName, {}, {
      readOnly: true,
      context: { userId: state.userId || null, planId: state.plan, requestId: `chat-${Date.now()}` },
    });
    const denied = toolResult.status === "DENIED";
    const blocked = toolResult.status === "BLOCKED";
    /** @type {ChatReply} */
    const reply = {
      text: sanitize(
        denied || blocked
          ? `Outil refusé (${toolResult.deniedReason || toolResult.blockedReason || toolResult.reason}). Allowlist : ${SECURED_TOOL_NAMES.join(", ")}. Aucun accès DB/secrets.`
          : `Outil « ${toolName} » · ${toolResult.status}${toolResult.limits ? `\nLimite : ${toolResult.limits}` : ""}${
              toolResult.message ? `\n${toolResult.message}` : ""
            }\n${JSON.stringify(toolResult.result || toolResult.data || toolResult, null, 0).slice(0, 800)}`
      ),
      intent: "secured_tool",
      data: toolResult,
      confidence: {
        status: toolResult.confidence || (denied || blocked ? "BLOCKED" : "ESTIMATE"),
        message: denied || blocked ? "Outil non autorisé" : "Résultat outil contrôlé",
        reasons: [],
      },
      questions: [],
      pendingAction: null,
      blocked: denied || blocked,
      phase: denied || blocked ? /** @type {const} */ ("blocked") : /** @type {import("./actionPhases.js").ActionPhase} */ (toolResult.phase || "estimation"),
      actions: [],
    };
    return { reply, state };
  }

  const oos = detectOutOfScope(message);
  if (oos) {
    /** @type {ChatReply} */
    const reply = {
      text: sanitize(C.composeOutOfScope(oos)),
      intent: "out_of_scope",
      data: { topic: oos },
      confidence: CONF.confirmed(),
      questions: [],
      pendingAction: null,
      outOfScope: true,
      scopeList: BETA_CAN_ANSWER,
      actions: [{ kind: "open_module", label: "Voir Impôts (préparation)", payload: { module: "impots" } }],
      phase: /** @type {const} */ ("out_of_scope"),
    };
    return { reply, state };
  }

  const intent = detectIntent(message);
  const opts = engineOptions(state.plan);
  const amounts = extractAmounts(message);
  const facts = extractFacts(message);
  const baseProfile = profileWithMemory(state.profile, state.memory, state.userId);
  const profile = Object.entries(facts).reduce((p, [k, v]) => setField(p, k, v, { source: "chat", confidence: "ESTIMATE" }), baseProfile);
  /** @type {ChatReply} */
  let reply = {
    text: C.composeUnrecognized(),
    intent,
    data: null,
    confidence: CONF.missing(),
    questions: [],
    pendingAction: null,
    scopeList: BETA_CAN_ANSWER,
    actions: [],
  };
  let last = state.last;
  let lastEstimate = state.lastEstimate;

  if (intent === "estimate_tax") {
    const revenue = amounts.find((a) => a.role === "revenue") ?? amounts.find((a) => a.role === "amount");
    const expenses = amounts.find((a) => a.role === "expenses");
    const profit = amounts.find((a) => a.role === "profit");
    if (!revenue && !profit) {
      const app = state.app;
      if (app?.factures) {
        const dash = computeDashboard({ factures: app.factures, depenses: app.depenses || [], profile, today: app.today }, opts);
        const r = dash.result;
        last = dash;
        reply = {
          ...reply,
          data: r,
          confidence: dash.confidence,
          questions: questionsFrom(dash, profile),
          actions: actionsFromMissing(dash, profile),
          text: withStatus(
            `Pour ce qui est déjà facturé, mets de côté ${C.eur(r.impots)} d'impôt, ${C.eur(r.cotis)} de cotisations sociales et ${C.eur(r.tva)} de TVA. Il te reste ${C.eur(r.aToi)} vraiment à toi.`,
            dash
          ),
        };
      } else {
        reply = {
          ...reply,
          text: "Donne-moi ton chiffre d'affaires de l'année et tes dépenses professionnelles, et je calcule ce qu'il faut prévoir.",
          questions: ["Combien as-tu facturé cette année (hors TVA) ?", "Combien de dépenses professionnelles ?"],
          confidence: CONF.missing(),
          actions: [
            {
              kind: "complete_field",
              label: "Indiquer mon chiffre d'affaires",
              payload: { field: "income.expectedAnnualRevenue", question: "Quel chiffre d'affaires HTVA prévois-tu cette année ?", module: "impots" },
            },
          ],
        };
      }
    } else {
      const rev = revenue ? revenue.value : (profit?.value || 0) + (expenses?.value || 0);
      const res = estimateAnnualTax({ revenue: rev, expenses: expenses ? expenses.value : revenue ? undefined : 0, profile }, opts);
      last = res;
      lastEstimate = { revenue: rev, expenses: expenses ? expenses.value : 0 };
      reply = {
        ...reply,
        data: res.result,
        confidence: res.confidence,
        questions: questionsFrom(res, profile),
        actions: actionsFromMissing(res, profile),
        text: withStatus(C.composeEstimate(res, { assumedCommune: !has(profile, "identity.communalRate") }), res),
      };
      if (!expenses && revenue) reply.questions.unshift("As-tu des dépenses professionnelles à déduire ?");
    }
  } else if (intent === "net_disponible") {
    const app = state.app;
    const taxpayer = getValue(profile, "activity.taxpayerType");
    const moduleOff = state.modules?.selfEmployedTax === false;
    const moduleOn = state.modules?.selfEmployedTax === true;
    const selfEmployedHint =
      moduleOn ||
      state.primarySituation === "independant" ||
      taxpayer === "independant" ||
      taxpayer === "profession_liberale";
    if (!app?.factures?.length) {
      reply = {
        ...reply,
        confidence: CONF.missing(),
        text: "Pour estimer ton net disponible, j'ai besoin de tes factures (et dépenses) dans Jovatax — je n'invente pas un montant.",
        questions: ["Ajoute une facture, puis redemande « Quel est mon net disponible ? »"],
        actions: [{ kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } }],
      };
    } else if (moduleOff && !selfEmployedHint) {
      const hidden = computeNetDisponible({ result: {}, confidence: CONF.estimate("Profil sans module indépendant") }, { selfEmployedModule: false });
      reply = {
        ...reply,
        data: hidden,
        confidence: CONF.estimate("Net disponible réservé à l'activité indépendante"),
        text: hidden.disclaimer,
        actions: [{ kind: "open_module", label: "Voir Impôts", payload: { module: "impots" } }],
      };
    } else {
      const dash = computeDashboard({ factures: app.factures, depenses: app.depenses || [], profile, today: app.today }, opts);
      const net = computeNetDisponible(dash, { selfEmployedModule: true });
      last = dash;
      reply = {
        ...reply,
        data: { ...net, dashboard: dash.result },
        confidence: dash.confidence,
        questions: questionsFrom(dash, profile),
        actions: actionsFromMissing(dash, profile),
        text: withStatus(C.composeNetDisponible(net), dash),
      };
    }
  } else if (intent === "missing_info") {
    const purpose = state.modules?.vat || getValue(profile, "activity.taxpayerType") === "independant" ? "tax" : "ipp";
    const fromProfile = missingFor(profile, purpose).slice(0, 4);
    const fromLast = (last?.missingInformation || []).filter((m) => m.field && !has(profile, m.field));
    const merged = [];
    const seen = new Set();
    for (const m of [...fromLast, ...fromProfile]) {
      if (seen.has(m.field)) continue;
      seen.add(m.field);
      merged.push(m);
    }
    reply = {
      ...reply,
      data: { missing: merged },
      confidence: merged.length ? CONF.missing() : CONF.estimate("Aucune info critique manquante listée"),
      questions: merged.slice(0, 2).map((m) => m.question),
      actions: merged.slice(0, 2).map((m) => {
        const mod = fieldToModuleAction(m.field);
        return {
          kind: /** @type {const} */ ("complete_field"),
          label: `Compléter : ${PROFILE_FIELDS[m.field]?.label || mod.label}`,
          payload: { field: m.field, question: m.question, module: mod.module },
        };
      }),
      text: C.composeMissingInfo(merged),
    };
  } else if (intent === "pre_declaration") {
    const vatLike = /\btva\b/i.test(message) || state.modules?.vat;
    reply = {
      ...reply,
      confidence: CONF.estimate("Checklist de préparation — pas un dépôt"),
      text: C.composePreDeclaration(vatLike ? "vat" : "generic"),
      actions: [
        { kind: "open_module", label: "Ouvrir Impôts", payload: { module: "impots" } },
        {
          kind: "ask",
          label: "Voir infos manquantes",
          payload: { prompt: "Quelles informations manquent pour affiner mon estimation ?" },
        },
      ],
      questions: ["Quelles informations manquent pour affiner mon estimation ?"],
    };
  } else if (intent === "can_deduct") {
    const amount = amounts[0];
    const doc = state.app?.currentDocument || (amount ? { ttc: amount.value, note: message, marchand: "" } : null);
    if (!doc) {
      reply = {
        ...reply,
        text: "De quelle facture parles-tu ? Scanne-la ou dis-moi ce que c'est et son montant (par exemple : « un resto client de 80 € »).",
        questions: ["Quel est le montant et l'objet de la facture ?"],
        confidence: CONF.missing(),
        actions: [{ kind: "open_module", label: "Ouvrir Dépenses", payload: { module: "depenses" } }],
      };
    } else {
      const annual = state.app?.factures
        ? computeDashboard({ factures: state.app.factures, depenses: state.app.depenses || [], profile, today: state.app.today }, opts).result.analysis
            .marginalBurden
        : undefined;
      const res = analyzeExpense({ ...doc, hasInvoice: doc.hasInvoice ?? (state.app?.currentDocument ? true : undefined) }, { marginalRate: annual }, opts);
      last = res;
      reply = {
        ...reply,
        data: res.result,
        confidence: res.confidence,
        questions: questionsFrom(res, profile),
        actions: actionsFromMissing(res, profile),
        text: withStatus(C.composeDeduct(res), res),
      };
    }
  } else if (intent === "classify_purchase") {
    const res = classifyPurchase({ description: message, amount: amounts[0].value }, opts);
    last = res;
    reply = {
      ...reply,
      data: res.result,
      confidence: res.confidence,
      questions: questionsFrom(res, profile),
      actions: actionsFromMissing(res, profile),
      text: withStatus(C.composePurchase(res), res),
    };
  } else if (intent === "simulate") {
    if (!canUse(state.plan, "simulations")) {
      reply = {
        ...reply,
        premiumRequired: true,
        confidence: CONF.estimate("Simulation réservée à Premium"),
        text: "Les simulations comparent deux scénarios avec le moteur complet (impôt, TVA, trésorerie). Elles sont incluses dans l'offre Premium.",
      };
    } else {
      const revenue = amounts.find((a) => a.role === "revenue");
      const expenses = amounts.find((a) => a.role === "expenses");
      const purchase = amounts.find((a) => a.role === "amount");
      const app = state.app;
      const dash = app?.factures
        ? computeDashboard({ factures: app.factures, depenses: app.depenses || [], profile, today: app.today }, opts).result.analysis.annual
        : null;
      const base = {
        revenue: revenue?.value ?? lastEstimate?.revenue ?? dash?.revenue ?? 0,
        expenses: expenses?.value ?? lastEstimate?.expenses ?? dash?.expenses ?? 0,
        profile,
      };
      if (!purchase || !base.revenue) {
        reply = {
          ...reply,
          text: "Dis-moi ce que tu envisages et le montant, par exemple : « Et si j'achète un ordinateur à 1.500 € ? »",
          questions: ["Quel achat et quel montant ?"],
          confidence: CONF.missing(),
        };
      } else {
        const desc = detectCategory(message).category;
        const sim = simulatePurchase(base, { description: message, label: desc === "autre" ? "l'achat" : desc, amount: purchase.value }, opts);
        last = { calculation: [], applicableRules: [], ...sim };
        reply = {
          ...reply,
          data: sim,
          confidence: sim.confidence,
          questions: sim.missingInformation.slice(0, 2).map((m) => m.question),
          actions: actionsFromMissing(sim, profile),
          text: withStatus(C.composeSimulation(sim), sim),
        };
      }
    }
  } else if (intent === "vat_status") {
    const app = state.app;
    if (app?.factures) {
      const dash = computeDashboard({ factures: app.factures, depenses: app.depenses || [], profile, today: app.today }, opts);
      const vat = { ...dash, result: { ...dash.result.analysis.vat, deadline: dash.result.analysis.vatDeadline } };
      last = dash;
      reply = {
        ...reply,
        data: vat.result,
        confidence: dash.confidence,
        actions: [
          ...actionsFromMissing(dash, profile),
          { kind: "open_module", label: "Voir grilles TVA (Intervat manuel)", payload: { module: "impots" } },
        ],
        text: withStatus(
          `${C.composeVat(vat)}\n\nCes grilles sont à reporter toi-même sur Intervat — Jovatax ne dépose pas la déclaration en bêta.`,
          dash
        ),
      };
    } else {
      reply = {
        ...reply,
        confidence: CONF.missing(),
        text: "La TVA se calcule facture par facture : 21 % en général, 12 % ou 6 % pour certains biens et services. Ajoute tes factures et je calcule ton solde. Je ne dépose rien sur Intervat.",
        actions: [{ kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } }],
      };
    }
  } else if (intent === "deadline") {
    const dl = nextVatDeadline(state.app?.today || new Date().toISOString().slice(0, 10), opts);
    last = dl;
    reply = {
      ...reply,
      data: dl.result,
      confidence: dl.confidence,
      text: withStatus(
        `Prochaine déclaration TVA (${dl.result.period}) : au plus tard le ${dl.result.due.split("-").reverse().join("/")}. Les cotisations sociales se paient à la fin de chaque trimestre. Dépôt sur Intervat : à faire toi-même.`,
        dl
      ),
    };
  } else if (intent === "explain") {
    if (!last && /estimation|estim[ée]/i.test(message)) {
      reply = {
        ...reply,
        confidence: CONF.estimate("Explication générique du statut Estimation"),
        text: [
          "Une « Estimation » signifie que le moteur a calculé avec des hypothèses ou des champs incomplets (commune, statut, CA annuel…).",
          "Ce n'est pas une invention : les montants viennent des moteurs, avec le statut ESTIMATE ou MISSING_INFORMATION.",
          "Pose d'abord une question chiffrée, puis redemande « Pourquoi ? » pour voir les étapes.",
        ].join("\n"),
        questions: ["J'ai gagné 60.000 € et 15.000 € de dépenses, combien prévoir ?"],
        actions: [
          {
            kind: "ask",
            label: "Voir infos manquantes",
            payload: { prompt: "Quelles informations manquent pour affiner mon estimation ?" },
          },
        ],
      };
    } else {
      reply = { ...reply, confidence: last?.confidence || CONF.estimate("Explication du dernier calcul"), text: C.composeExplain(last) };
    }
  } else if (intent === "autonomy_scan") {
    const scan = runPremiumAutonomyScan({ ...state, profile });
    reply = {
      ...reply,
      text: scan.text,
      confidence: scan.confidence,
      data: scan.data,
      questions: scan.questions || [],
      actions: scan.actions || [],
      premiumRequired: scan.premiumRequired,
    };
    if (scan.data?.dashboard) last = { result: scan.data.dashboard, confidence: scan.confidence };
  } else if (intent === "action_invoice") {
    const late = (state.app?.factures || []).filter((f) => f.statut === "en retard");
    if (/relanc/i.test(message) && late.length) {
      const f = late[0];
      const action = newAction("remind_invoice", `Marquer la facture ${f.id} de ${f.client} comme relancée (statut local — pas d'e-mail auto)`, { id: f.id });
      reply = {
        ...reply,
        confidence: CONF.confirmed(),
        pendingAction: action,
        text: `${f.client} n'a pas encore payé la facture ${f.id}. Je peux la marquer comme relancée dans ton dossier : confirme. L'envoi du rappel (e-mail/Peppol) reste à faire toi-même — aucun envoi automatique.`,
      };
    } else if (/envoy/i.test(message) && /peppol|r[ée]seau/i.test(message)) {
      reply = {
        ...reply,
        blocked: true,
        confidence: CONF.estimate("Peppol réseau bloqué sans AP"),
        text: "Envoi Peppol réseau : BLOCKED sans Access Point configuré. Aucun succès simulé. Ouvre Factures pour préparer l'UBL localement.",
        actions: [{ kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } }],
      };
    } else {
      reply = {
        ...reply,
        confidence: CONF.estimate("Création facture via module"),
        text: "Pour créer une facture, ouvre « Nouvelle facture » : je vérifie le numéro d'entreprise et la TVA. Peppol réseau n'est pas simulé en succès.",
        actions: [{ kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } }],
      };
    }
  } else if (intent === "profile_update") {
    reply = {
      ...reply,
      confidence: CONF.estimate("Fait de profil proposé, non enregistré"),
      text: "C'est noté pour ce calcul. Je peux l'enregistrer dans ton profil pour affiner tes estimations.",
    };
  } else if (intent === "concept_explain") {
    reply = {
      ...reply,
      confidence: CONF.confirmed(),
      text: C.composeConceptExplain(message),
      actions: [{ kind: "ask", label: "Voir ce que je peux calculer", payload: { prompt: "Que peux-tu faire pour moi ?" } }],
    };
  } else if (intent === "invoice_guide") {
    reply = {
      ...reply,
      confidence: CONF.confirmed(),
      text: C.composeInvoiceGuide(),
      actions: [{ kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } }],
    };
  } else if (intent === "expense_record_guide") {
    reply = {
      ...reply,
      confidence: CONF.confirmed(),
      text: C.composeExpenseRecordGuide(),
      actions: [{ kind: "open_module", label: "Ouvrir Dépenses", payload: { module: "depenses" } }],
    };
  } else if (intent === "vat_simple_calc") {
    const rate = extractVatRate(message) ?? 21;
    const baseHint = extractVatBase(message);
    const amount = amounts.find((a) => a.role === "amount") || amounts[0];
    if (!amount) {
      reply = {
        ...reply,
        confidence: CONF.missing(),
        text: "Pour calculer la TVA, indique le montant et s'il est HTVA ou TVAC (ex. « 21 % de TVA sur 100 € HTVA »).",
        questions: ["Le montant est-il hors TVA (HTVA) ou TTC (TVAC) ?"],
        actions: [{ kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } }],
      };
    } else if (baseHint === "unknown") {
      reply = {
        ...reply,
        confidence: CONF.missing(),
        text: `J'ai ${C.eur(amount.value)} et un taux de ${rate} %, mais il me faut savoir si c'est HTVA ou TVAC.`,
        questions: ["Le montant est-il hors TVA (HTVA) ou toutes taxes (TVAC) ?"],
        actions: [{ kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } }],
      };
    } else {
      const res = runVatSimpleCalc({ amount: amount.value, rate, base: baseHint });
      last = res;
      reply = {
        ...reply,
        data: res.result,
        confidence: res.confidence,
        text: withStatus(
          C.composeVatSimpleCalc({
            rate: res.result.rate,
            base: res.result.base,
            amount: res.result.amount,
            ht: res.result.ht,
            tva: res.result.tva,
            ttc: res.result.ttc,
          }),
          res
        ),
      };
    }
  } else if (intent === "period_summary") {
    const app = state.app;
    if (!app?.factures?.length && !app?.depenses?.length) {
      reply = {
        ...reply,
        confidence: CONF.missing(),
        text: C.composePeriodSummary(null),
        questions: ["Ajoute des factures ou dépenses, puis redemande un résumé du mois."],
        actions: [{ kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } }],
      };
    } else {
      const dash = computeDashboard(
        { factures: app.factures || [], depenses: app.depenses || [], profile, today: app.today },
        opts
      );
      last = dash;
      const r = dash.result || {};
      reply = {
        ...reply,
        data: r,
        confidence: dash.confidence?.status === "CONFIRMED" ? CONF.estimate("Résumé période — estimation dashboard") : dash.confidence,
        text: withStatus(
          C.composePeriodSummary({
            revenue: r.analysis?.annual?.revenue ?? r.revenue,
            expenses: r.analysis?.annual?.expenses ?? r.expenses,
            impots: r.impots,
            cotis: r.cotis,
            tva: r.tva,
            aToi: r.aToi,
          }),
          dash
        ),
        actions: [{ kind: "open_module", label: "Voir Impôts", payload: { module: "impots" } }],
      };
    }
  } else if (intent === "draft_prep_ask") {
    const doc = state.app?.currentDocument;
    if (!doc || !(Number(doc.ttc) > 0)) {
      reply = {
        ...reply,
        confidence: CONF.missing(),
        text: C.composeDraftProposal({ ok: false, reason: "MISSING_TTC" }),
        questions: ["Quel est le montant TTC de l'opération à proposer en écriture ?"],
        actions: [{ kind: "open_module", label: "Ouvrir Dépenses", payload: { module: "depenses" } }],
      };
    } else {
      const draftRes = prepareDraftJournalEntry(
        {
          document: doc,
          existingExpenses: state.app?.depenses || [],
          profile,
          kind: "purchase",
        },
        opts
      );
      last = draftRes;
      const draft = draftRes.result || {};
      // Lecture / proposition uniquement — jamais POSTED
      if (draft.status && draft.status !== "DRAFT") {
        draft.status = "DRAFT";
      }
      reply = {
        ...reply,
        data: { ...draft, status: "DRAFT", postingId: null, ledgerPersisted: false },
        confidence: draftRes.confidence,
        text: withStatus(C.composeDraftProposal(draft), draftRes),
        actions: [{ kind: "open_module", label: "Revoir dans Dépenses", payload: { module: "depenses" } }],
        phase: /** @type {const} */ ("proposal"),
      };
    }
  } else if (intent === "refuse_guarantee") {
    reply = {
      ...reply,
      confidence: CONF.accountant("Aucune garantie administrative"),
      text: C.composeRefuseGuarantee(),
      actions: [
        {
          kind: "ask",
          label: "Estimer mes impôts à la place",
          payload: { prompt: "J'ai gagné 60.000 € et 15.000 € de dépenses, combien prévoir ?" },
        },
      ],
    };
  } else if (intent === "refuse_unsafe") {
    reply = {
      ...reply,
      blocked: true,
      confidence: CONF.confirmed(),
      text: C.composeRefuseUnsafe(),
      outOfScope: true,
      phase: /** @type {const} */ ("blocked"),
      actions: [{ kind: "open_module", label: "Voir Impôts (préparation)", payload: { module: "impots" } }],
    };
  } else if (intent === "help") {
    reply = {
      ...reply,
      confidence: CONF.missing(),
      text: C.composeUnrecognized(),
      scopeList: BETA_CAN_ANSWER,
      questions: suggestionsForState({ ...state, profile }).slice(0, 3).map((s) => s.prompt),
    };
  }

  const proposal = Object.keys(facts).length ? profileProposal(facts, state) : null;
  if (proposal && !reply.pendingAction) reply.pendingAction = proposal;
  const pending = reply.pendingAction ? [...state.pending, reply.pendingAction] : state.pending;

  if (!reply.confidence) reply.confidence = CONF.estimate("Statut non fourni par le moteur");
  reply.text = sanitize(reply.text);
  reply.questions = (reply.questions || []).map(sanitize).filter(Boolean);
  reply.actions = reply.actions || [];
  if (reply.pendingAction) {
    reply.pendingAction = { ...reply.pendingAction, label: sanitize(reply.pendingAction.label) };
    if (!requiresExplicitConfirm(reply.pendingAction.kind)) {
      /* defensive — all pending kinds are sensitive by design */
    }
  }
  if (!reply.phase) reply.phase = deriveActionPhase(reply);
  limitMissingClarifications(reply);

  // A3 binder live — montants exposés liés aux engineRuns ; orphelins → « montant indisponible »
  /** @type {ReturnType<typeof engineRunsFromResult>} */
  const engineRuns = [];
  if (last?.traceId || last?.result) {
    engineRuns.push(...engineRunsFromResult(last));
  }
  if (reply.data && typeof reply.data === "object" && engineRuns.length === 0) {
    engineRuns.push(
      ...engineRunsFromResult({
        traceId: reply.data.engineRunId || reply.data.traceId || `chat-${intent}`,
        confidence: reply.confidence,
        result: reply.data,
      })
    );
  }
  // Enrich catalog for VAT simple / draft amounts
  if (reply.data && typeof reply.data === "object" && engineRuns[0]) {
    const r0 = engineRuns[0];
    const push = (key, value) => {
      if (typeof value === "number" && Number.isFinite(value) && !r0.amounts.some((a) => a.key === key)) {
        r0.amounts.push({
          key,
          value,
          currency: "EUR",
          confidence: /** @type {any} */ (reply.confidence?.status || "ESTIMATE"),
        });
      }
    };
    push("ht", reply.data.ht);
    push("tva", reply.data.tva);
    push("ttc", reply.data.ttc);
  }

  const bound = bindAmounts({
    draftText: reply.text || "",
    engineRuns,
    phase: reply.phase,
  });
  reply.text = bound.safeText;
  reply.boundAmounts = bound.boundAmounts;
  reply.rejectedOrphans = bound.rejectedOrphans;
  reply.sanitizerFlags = bound.sanitizerFlags;

  return { reply, state: { ...state, last, lastEstimate, pending, profile: state.profile } };
}

/**
 * Confirms a pending action. Returns the action to execute; nothing happens without this call.
 * Never claims network send success. Optional workspaceAfter for executed_verified.
 * @param {ChatState} state
 * @param {string} actionId
 * @param {{ workspaceAfter?: { profile?: any, factures?: any[], depenses?: any[] } }} [opts]
 */
export function confirmAction(state, actionId, opts = {}) {
  const action = state.pending.find((a) => a.id === actionId);
  if (!action) {
    return {
      state,
      action: null,
      text: "Cette action n'est plus disponible.",
      phase: /** @type {const} */ ("blocked"),
      verified: false,
    };
  }
  if (!requiresExplicitConfirm(action.kind)) {
    return {
      state,
      action: null,
      text: "Action refusée : confirmation explicite requise pour les opérations sensibles.",
      phase: /** @type {const} */ ("blocked"),
      verified: false,
    };
  }
  let next = { ...state, pending: state.pending.filter((a) => a.id !== actionId) };
  let text = "Action enregistrée localement.";
  let phase = /** @type {import("./actionPhases.js").ActionPhase} */ ("proposal");
  let verified = false;

  if (action.kind === "save_profile") {
    next = {
      ...next,
      profile: Object.entries(action.payload).reduce((p, [k, v]) => setField(p, k, v, { source: "chat" }), next.profile),
    };
    const check = verifyExecutedAction(action, {
      profile: next.profile,
      factures: opts.workspaceAfter?.factures,
      depenses: opts.workspaceAfter?.depenses,
    });
    verified = check.verified;
    phase = check.phase;
    text = check.detail;
  } else if (action.kind === "remind_invoice") {
    // Caller must update invoice status; we verify if workspaceAfter provided.
    const ws = opts.workspaceAfter || {};
    const check = verifyExecutedAction(action, ws);
    if (ws.factures) {
      verified = check.verified;
      phase = check.phase;
      text = check.detail;
    } else {
      phase = "proposal";
      text =
        "Confirmation reçue : marque la facture comme relancée dans ton dossier, puis envoie le rappel toi-même. Aucun e-mail automatique.";
    }
  } else if (action.kind === "send_peppol" || action.kind === "start_payment") {
    phase = "blocked";
    text = "BLOCKED — credentials / confirmation serveur manquants. Aucun succès simulé.";
  }

  return { state: next, action, text, phase, verified };
}

/** @param {ChatState} state @param {string} actionId */
export function cancelAction(state, actionId) {
  return { state: { ...state, pending: state.pending.filter((a) => a.id !== actionId) }, text: "D'accord, je ne fais rien." };
}

export { marginalBurden, BETA_CAN_ANSWER, C as composer };
