// @ts-check
import { canUse } from "../premium.js";
import { computeDashboard } from "../taxEngine.js";
import { nextVatDeadline } from "../engines/vatEngine.js";
import { checkDocument } from "../jovataxCheck.js";
import { engineOptions } from "../premium.js";

/**
 * Analyse autonome Premium : données user + moteurs uniquement.
 * Pas d'invention de règles / échéances / succès réseau.
 * @param {import("./chatbot.js").ChatState} state
 * @returns {{ text: string, confidence: { status: string, message: string, reasons: any[] }, data: any, questions: string[], actions: any[], premiumRequired?: boolean }}
 */
export function runPremiumAutonomyScan(state) {
  if (!canUse(state.plan, "assistant_premium")) {
    return {
      text: "L'analyse autonome de ton dossier (incohérences, échéances, impacts) est réservée à Standard Plus / Pro+. L'assistant Essentiel ou Standard répond aux questions ciblées via les mêmes moteurs.",
      confidence: { status: "ESTIMATE", message: "Fonction Standard Plus+", reasons: [] },
      data: null,
      questions: [],
      actions: [],
      premiumRequired: true,
    };
  }

  const app = state.app;
  const opts = engineOptions(state.plan);
  const today = app?.today || new Date().toISOString().slice(0, 10);
  const factures = app?.factures || [];
  const depenses = app?.depenses || [];
  const questions = [];
  /** @type {any[]} */
  const actions = [];
  const findings = [];

  if (!factures.length && !depenses.length) {
    return {
      text: "Je n'ai aucune facture ni dépense dans ton dossier. Ajoute-les pour que je puisse analyser impacts TVA/IPP et incohérences — je n'invente pas de chiffres.",
      confidence: { status: "MISSING_INFORMATION", message: "Dossier vide", reasons: [] },
      data: { empty: true },
      questions: ["Ajoute une facture HTVA", "Encode une dépense avec justificatif"],
      actions: [
        { kind: "open_module", label: "Ouvrir Factures", payload: { module: "factures" } },
        { kind: "open_module", label: "Ouvrir Dépenses", payload: { module: "depenses" } },
      ],
    };
  }

  const dash = computeDashboard(
    { factures, depenses, profile: state.profile, today },
    opts
  );
  const dl = nextVatDeadline(today, opts);

  const late = factures.filter((f) => f.statut === "en retard");
  if (late.length) {
    findings.push(`${late.length} facture(s) en retard (statut local).`);
    actions.push({
      kind: "ask",
      label: "Relancer la plus ancienne",
      payload: { prompt: "Relance la facture en retard" },
    });
  }

  const demo = [...factures, ...depenses].filter((x) => x?.dataset === "demo");
  if (demo.length) {
    findings.push(
      `${demo.length} élément(s) marqués « demo » — ne pas traiter comme dossier fiscal réel.`
    );
  }

  // Spot-check up to 5 expenses via JovataxCheck
  let flagCount = 0;
  for (const d of depenses.slice(0, 5)) {
    try {
      const check = checkDocument(
        {
          ttc: d.ttc ?? d.montant,
          tva: d.tva,
          tauxTva: d.tauxTva,
          date: d.date,
          marchand: d.marchand || d.fournisseur,
          note: d.note || d.categorie,
          hasInvoice: true,
          invoiceNumber: d.invoiceNumber,
        },
        { existing: depenses.filter((x) => x.id !== d.id) },
        opts
      );
      const flags = check?.result?.flags || [];
      flagCount += flags.length;
    } catch {
      /* moteur optionnel — ne pas inventer */
    }
  }
  if (flagCount) {
    findings.push(`${flagCount} signal(aux) Check sur les dépenses récentes (à revoir).`);
    actions.push({ kind: "open_module", label: "Voir Dépenses", payload: { module: "depenses" } });
  }

  const r = dash.result;
  findings.push(
    `À provisionner (moteur) : impôt ~${fmt(r.impots)}, cotisations ~${fmt(r.cotis)}, TVA ~${fmt(r.tva)} ; net estimé ~${fmt(r.aToi)}.`
  );
  findings.push(
    `Prochaine échéance TVA calculée (${dl.result.period}) : ${dl.result.due} — dépôt Intervat à faire toi-même, Jovatax ne dépose pas.`
  );

  if (dash.missingInformation?.length) {
    for (const m of dash.missingInformation.slice(0, 2)) {
      questions.push(m.question);
    }
  }

  const status = dash.confidence?.status || "ESTIMATE";
  return {
    text: [
      "Analyse autonome de TON dossier (données autorisées + moteurs Jovatax) :",
      ...findings.map((f) => `• ${f}`),
      "",
      "Statuts : les montants sont des estimations/calculs moteurs, pas une déclaration officielle.",
      "Peppol / paiement / dépôt Intervat : jamais exécutés sans credentials + confirmation explicite.",
    ].join("\n"),
    confidence: dash.confidence || { status, message: "Analyse moteur", reasons: [] },
    data: { dashboard: r, vatDeadline: dl.result, lateCount: late.length, checkFlags: flagCount },
    questions,
    actions: [
      ...actions,
      { kind: "open_module", label: "Voir Impôts", payload: { module: "impots" } },
    ],
  };
}

function fmt(n) {
  const v = Number(n) || 0;
  return `${v.toLocaleString("fr-BE", { maximumFractionDigits: 0 })} €`;
}

/**
 * Impact d'une facture / dépense via moteurs (Premium autonomy helper).
 * @param {"invoice"|"expense"} kind
 * @param {any} doc
 * @param {import("./chatbot.js").ChatState} state
 */
export function explainDocumentImpact(kind, doc, state) {
  if (!doc) {
    return {
      text: "Quel document ? Indique le montant et l'objet, ou ouvre le module Factures/Dépenses.",
      confidence: { status: "MISSING_INFORMATION", message: "Document manquant", reasons: [] },
      questions: ["Montant HTVA et objet ?"],
    };
  }
  const opts = engineOptions(state.plan);
  const today = state.app?.today || new Date().toISOString().slice(0, 10);
  const factures = [...(state.app?.factures || [])];
  const depenses = [...(state.app?.depenses || [])];
  if (kind === "invoice") factures.push(doc);
  else depenses.push(doc);
  const dash = computeDashboard(
    { factures, depenses, profile: state.profile, today },
    opts
  );
  return {
    text: `En intégrant ce document dans le calcul moteur : TVA provision ~${fmt(dash.result.tva)}, impôt ~${fmt(dash.result.impots)}, net ~${fmt(dash.result.aToi)}. Ce n'est pas un dépôt officiel.`,
    confidence: dash.confidence,
    data: dash.result,
  };
}
