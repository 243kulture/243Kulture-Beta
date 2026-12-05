// @ts-check
import { STATUS_MESSAGES } from "../core/confidence.js";
import { round2 } from "../core/math.js";
import { BETA_CAN_ANSWER } from "./suggestions.js";

export const eur = (n) =>
  `${round2(n).toLocaleString("fr-BE", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).replace(/\u202f/g, ".").replace(/\s/g, ".")} €`;
const pct = (r) => `${round2(r * 100).toLocaleString("fr-BE")} %`;

/** Confidence footer: fixed status message plus the main reasons. */
export function statusLine(conf) {
  const reasons = (conf.reasons || []).filter((r) => r.status === conf.status).slice(0, 2).map((r) => r.reason);
  return [STATUS_MESSAGES[conf.status], ...reasons].join(" ");
}

/** Honest list of what beta can answer. */
export function composeScopeList() {
  return ["En bêta, je peux :", ...BETA_CAN_ANSWER.map((s) => `• ${s}`)].join("\n");
}

/**
 * Out-of-scope topics (Intervat send, Peppol, bank…) — never invent success.
 * @param {{ label: string }} topic
 */
export function composeOutOfScope(topic) {
  return [
    `Hors périmètre de la bêta : ${topic.label}.`,
    "Je ne simule pas d'envoi Intervat, de succès Peppol ni de connexion bancaire.",
    "",
    composeScopeList(),
    "",
    "Utilise les suggestions ci-dessous pour une question que je sais calculer.",
  ].join("\n");
}

/**
 * Unrecognized intent — clearer than a generic HELP dump.
 */
export function composeUnrecognized() {
  return [
    "Je n'ai pas encore assez de contexte pour calculer.",
    "Je suis ton spécialiste compta / fiscalité / TVA belge : je m’appuie sur les moteurs Jovatax et ton dossier — pas sur une réponse inventée.",
    "",
    composeScopeList(),
    "",
    "Reformule avec un montant, une facture, ou une situation (particulier, propriétaire, indépendant).",
  ].join("\n");
}

/**
 * @param {{ hidden?: boolean, netDisponible?: number, reserves?: { tva: number, cotis: number, impots: number, total: number }, disclaimer?: string }} net
 */
export function composeNetDisponible(net) {
  if (net.hidden || net.netDisponible == null || !net.reserves) {
    return net.disclaimer || "Le net disponible n'est pas disponible pour ce profil.";
  }
  return [
    `Ton net disponible estimé est de ${eur(net.netDisponible)}.`,
    `Réserves indicatives : TVA ${eur(net.reserves.tva)}, cotisations ${eur(net.reserves.cotis)}, impôts ${eur(net.reserves.impots)} (total ${eur(net.reserves.total)}).`,
    net.disclaimer || "Le net disponible est une estimation. Les montants dus à l'État peuvent différer après déclaration.",
  ].join("\n");
}

/**
 * @param {{ field: string, question: string }[]} missing
 */
export function composeMissingInfo(missing) {
  if (!missing.length) {
    return "Pour ce calcul, je n'ai pas d'information manquante critique. Tu peux quand même préciser ta commune ou ta situation familiale pour affiner.";
  }
  const lines = ["Il manque des informations pour affiner le résultat :", ...missing.slice(0, 4).map((m) => `• ${m.question}`)];
  lines.push("Utilise le bouton ci-dessous ou réponds directement dans le chat.");
  return lines.join("\n");
}

/**
 * Pre-declaration checklist — preparation only, no filing claim.
 * @param {"vat"|"ipp"|"generic"} kind
 */
export function composePreDeclaration(kind) {
  if (kind === "vat") {
    return [
      "Avant de reporter ta déclaration TVA sur Intervat :",
      "• Vérifie tes factures de vente et d'achat de la période",
      "• Contrôle les grilles préparées dans Impôts (pas d'envoi automatique)",
      "• Complète les infos manquantes signalées (régime TVA, CA annuel…)",
      "• Dépose ensuite toi-même sur Intervat — Jovatax ne dépose pas à ta place en bêta",
    ].join("\n");
  }
  return [
    "Avant ta déclaration d'impôts :",
    "• Vérifie ton statut, ta commune au 1er janvier et ta situation familiale",
    "• Relève les montants issus des moteurs (estimation ≠ déclaration officielle)",
    "• Complète les infos manquantes via le profil fiscal",
    "• En cas de RULE_CONFLICT ou « À faire vérifier », passe par un comptable",
  ].join("\n");
}

export function composeEstimate(res, inputs) {
  const r = res.result;
  const lines = [];
  if (r.taxpayerType === "independant" || r.taxpayerType === "profession_liberale") {
    lines.push(`Avec ${eur(r.revenue)} de chiffre d'affaires et ${eur(r.expenses || 0)} de dépenses professionnelles, ton bénéfice est de ${eur(r.profit)}.`);
    lines.push(`Prévois environ ${eur(r.provision)} pour l'année : ${eur(r.incomeTax)} d'impôt sur le revenu et ${eur(r.socialContributions)} de cotisations sociales.`);
    lines.push(`Ça fait à peu près ${eur(r.monthly)} à mettre de côté chaque mois.`);
  } else {
    lines.push(`Sur ${eur(r.revenue)} de revenus, l'impôt estimé est de ${eur(r.incomeTax)}.`);
  }
  lines.push(`Ton taux marginal est de ${pct(r.marginalRate)} : chaque euro de bénéfice en plus coûte environ ${Math.round(r.marginalRate * 100)} centimes d'impôt, plus la taxe communale.`);
  if (inputs && inputs.assumedCommune) lines.push(`La taxe communale est comptée à ${pct(r.communalRate)} en attendant de connaître ta commune.`);
  lines.push("La TVA que tu factures n'est pas comprise : elle se reverse à part.");
  return lines.join("\n");
}

export function composeDeduct(res) {
  const r = res.result;
  const verdicts = {
    oui: "Oui, cette dépense est déductible.",
    partiel: `Oui, en partie : ${pct(r.fiscalRate)} de la dépense est déductible.`,
    non: "Non, cette dépense n'est pas déductible.",
    a_verifier: "Probablement, mais Jovatax ne peut pas le confirmer seul pour ce type de dépense.",
  };
  const lines = [verdicts[r.verdict]];
  if (r.treatment === "investissement" && r.depreciation) {
    lines.push(`C'est un investissement : il s'amortit sur ${r.depreciation.years} ans, soit ${eur(r.depreciation.annual)} déduits par an.`);
  } else if (r.verdict !== "non") {
    lines.push(`Montant déductible cette année : ${eur(r.deductibleAmount)}.`);
  }
  if (r.vatRecoverable > 0) lines.push(`TVA récupérable : ${eur(r.vatRecoverable)}.`);
  if (r.taxSaving) lines.push(`Économie d'impôt estimée : ${eur(r.taxSaving)}.`);
  lines.push(`Conditions : ${r.conditions.join(", ")}.`);
  return lines.join("\n");
}

export function composePurchase(res) {
  const r = res.result;
  const lines = [`Catégorie : ${r.category}. Montant hors TVA : ${eur(r.ht)}, TVA : ${eur(r.vat)} (récupérable : ${eur(r.deductibleVat)}).`];
  if (r.treatment === "investissement") {
    lines.push(`Traitement : investissement, amorti sur ${r.depreciation.years} ans (${eur(r.depreciation.annual)} par an).`);
  } else if (r.treatment === "prive") {
    lines.push("Traitement : dépense privée, ni charge ni amortissement.");
  } else {
    lines.push("Traitement : charge de l'année.");
  }
  lines.push(`Impact sur ton résultat cette année : −${eur(r.resultImpact)}.`);
  if (r.taxImpact) lines.push(`Impact sur l'impôt : environ −${eur(r.taxImpact)}.`);
  return lines.join("\n");
}

export function composeSimulation(sim) {
  const a = sim.scenarioA;
  const b = sim.scenarioB;
  const sign = (n) => (n > 0 ? `+${eur(n)}` : `−${eur(Math.abs(n))}`);
  return [
    `${a.label} → ${b.label} :`,
    `• Impôt et cotisations : ${sign(sim.taxImpact)}`,
    `• Solde TVA : ${sign(sim.vatImpact)}`,
    `• Résultat comptable : ${sign(sim.accountingImpact)}`,
    `• Trésorerie : ${sign(sim.cashImpact)}`,
    `Hypothèses : ${sim.assumptions.slice(0, 3).join(" ")}`,
  ].join("\n");
}

export function composeVat(res) {
  const r = res.result;
  const lines = [`TVA collectée : ${eur(r.collected)}, TVA récupérable : ${eur(r.deductible)}.`];
  lines.push(r.balance >= 0 ? `Solde à payer : ${eur(r.balance)}.` : `Solde en ta faveur : ${eur(-r.balance)}.`);
  if (r.deadline) lines.push(`Déclaration ${r.deadline.quarter} à déposer au plus tard le ${r.deadline.due.split("-").reverse().join("/")}.`);
  return lines.join("\n");
}

export function composeExplain(last) {
  if (!last) return "Pose-moi d'abord une question chiffrée, je t'expliquerai ensuite chaque étape du calcul.";
  const seen = new Set();
  const unique = last.calculation.filter((s) => !seen.has(s.label) && seen.add(s.label));
  const steps = unique.slice(-12).map((s) => `• ${s.label} : ${typeof s.value === "number" ? eur(s.value) : s.value}`);
  const rules = last.applicableRules.slice(0, 4).map((r) => `– ${r.rule}`);
  return ["Voici les étapes du calcul :", ...steps, "Règles appliquées :", ...rules].join("\n");
}

export const HELP =
  "Je suis spécialisé comptabilité, fiscalité et TVA belges. Je peux estimer tes impôts, dire si une dépense est déductible, calculer la TVA, comparer deux scénarios ou rappeler tes échéances. Exemple : « J'ai gagné 60.000 € et 15.000 € de dépenses, combien prévoir ? »";

export const WELCOME_BETA =
  "Copilote compta & fiscalité belges (IPP, TVA, cotisations). Je m’appuie sur ton dossier autorisé et les moteurs Jovatax — je raisonne d’abord, et je ne fais une action sensible qu’après ta confirmation. Pose une question en français courant ou choisis une suggestion.";

/** @type {Record<string, string>} */
const CONCEPTS = {
  tva: "La TVA (taxe sur la valeur ajoutée) est un impôt sur la consommation. En Belgique, le taux standard est 21 % ; certains biens/services sont à 12 % ou 6 %. Tu la factures à tes clients (TVA collectée) et tu récupères celle de tes achats pro (TVA déductible), puis tu declares le solde.",
  ht_ttc: "HTVA (hors TVA) = montant avant taxe. TVAC / TTC = montant toutes taxes comprises (HT + TVA). Exemple : 100 € HTVA à 21 % → 21 € de TVA → 121 € TVAC.",
  ca_benefice: "Le chiffre d'affaires, c'est ce que tu factures. Le bénéfice, c'est CA moins charges professionnelles déductibles. L'impôt porte sur le bénéfice (et d'autres revenus), pas sur le CA brut.",
  depense_pro: "Une dépense professionnelle sert ton activité (justificatif, lien avec le revenu). Une dépense privée ne se déduit pas. Les usages mixtes (téléphone, véhicule…) demandent souvent un % pro — et parfois un comptable.",
  facture: "Une facture belge mentionne notamment : tes coordonnées et n° d'entreprise, celles du client, date et numéro, description, montants HT/TVA/TVAC, taux. Pour B2B, la facturation électronique structurée se généralise (Peppol) — la préparation locale ≠ envoi réseau.",
  declaration_tva: "La déclaration TVA récapitule collectée vs déductible sur une période (souvent trimestrielle). Jovatax prépare des grilles à vérifier ; le dépôt sur Intervat reste à faire toi-même en bêta.",
  ipp: "L'IPP (impôt des personnes physiques) taxe tes revenus (salaires, bénéfices d'indépendant, etc.) selon des barèmes progressifs, plus taxe communale. Les estimations Jovatax sont indicatives (statut ESTIMATE).",
  cotisations: "Les cotisations sociales des indépendants financent ta protection sociale. Elles sont estimées (souvent ~20,5 % du revenu) puis régularisées — une estimation n'est pas le décompte officiel de la caisse.",
  principal_compl: "Indépendant à titre principal : l'activité est ton statut social principal. À titre complémentaire : tu as déjà un statut principal (ex. salarié) et l'indépendant est accessoire — les minima de cotisations diffèrent.",
  charge_immo: "Une charge se déduit l'année ; une immobilisation (bien durable) s'amortit sur plusieurs années. Le seuil et la nature du bien comptent — le moteur classifie, un comptable tranche les cas limites.",
};

/**
 * @param {string} message
 */
export function composeConceptExplain(message) {
  const t = String(message || "").toLowerCase();
  /** @type {string[]} */
  const bits = [];
  if (/tva/.test(t) && !/htva|tvac|ttc/.test(t)) bits.push(CONCEPTS.tva);
  if (/htva|tvac|ttc|hors tva/.test(t)) bits.push(CONCEPTS.ht_ttc);
  if (/chiffre d'affaires|b[ée]n[ée]fice/.test(t)) bits.push(CONCEPTS.ca_benefice);
  if (/d[ée]pense (professionnelle|priv)/.test(t)) bits.push(CONCEPTS.depense_pro);
  if (/facture/.test(t) && !/htva|tvac/.test(t)) bits.push(CONCEPTS.facture);
  if (/d[ée]claration tva/.test(t)) bits.push(CONCEPTS.declaration_tva);
  if (/imp[ôo]t des personnes|ipp\b/.test(t)) bits.push(CONCEPTS.ipp);
  if (/cotisations? sociales?/.test(t)) bits.push(CONCEPTS.cotisations);
  if (/principal|compl[ée]mentaire/.test(t)) bits.push(CONCEPTS.principal_compl);
  if (/charge|immobilisation/.test(t)) bits.push(CONCEPTS.charge_immo);
  if (!bits.length) {
    return [
      "Je peux expliquer des notions belges de base : TVA, HTVA/TVAC, CA vs bénéfice, dépense pro, facture, IPP, cotisations.",
      "Pose une question du type « Qu'est-ce que la TVA ? » ou « Différence entre HTVA et TVAC ».",
    ].join("\n");
  }
  return [...bits, "Ceci est pédagogique (CONFIRMED concept) — pas un conseil personnalisé sur ton dossier."].join("\n\n");
}

export function composeInvoiceGuide() {
  return [
    "Pour créer ou vérifier une facture dans Jovatax :",
    "• Ouvre le module Factures → Nouvelle facture",
    "• Vérifie n° d'entreprise, client, mentions obligatoires, HT / taux / TVAC",
    "• Peppol : tu peux préparer l'UBL localement ; l'envoi réseau n'est pas simulé en succès sans Access Point",
    "Aucun montant inventé ici — les calculs TVA partent des moteurs quand tu fournis HT et taux.",
  ].join("\n");
}

export function composeExpenseRecordGuide() {
  return [
    "Pour enregistrer une dépense / facture d'achat :",
    "• Ouvre Dépenses → ajoute le justificatif (scan, photo ou saisie)",
    "• Indique montant (HT ou TVAC), taux, % professionnel si usage mixte",
    "• Le moteur analyse déductibilité et peut proposer un brouillon d'écriture (DRAFT) — jamais POSTED sans toi",
    "Demande ensuite « Est-ce déductible ? » avec le montant, ou « Prépare une proposition d'écriture ».",
  ].join("\n");
}

/**
 * @param {{ rate: number, base: "ht"|"ttc", amount: number, ht: number, tva: number, ttc: number }} calc
 */
export function composeVatSimpleCalc(calc) {
  const baseLabel = calc.base === "ht" ? "HTVA" : "TVAC";
  return [
    `Calcul TVA ${calc.rate} % sur ${eur(calc.amount)} (${baseLabel}) :`,
    `• Hors TVA : ${eur(calc.ht)}`,
    `• TVA : ${eur(calc.tva)}`,
    `• TVAC : ${eur(calc.ttc)}`,
    "Montants issus du moteur TVA (split / taux belges) — pas une invention texte.",
  ].join("\n");
}

/**
 * @param {{ ok?: boolean, status?: string, reason?: string, lines?: any[], category?: string, confirmRequired?: boolean, enclosedReady?: boolean }} draft
 */
export function composeDraftProposal(draft) {
  if (!draft || draft.ok === false) {
    return [
      "Je ne peux pas proposer d'écriture pour l'instant.",
      draft?.reason === "MISSING_TTC"
        ? "Il manque un montant TTC (document ou saisie)."
        : "Donne un justificatif avec montant, ou ouvre Dépenses pour préparer le brouillon.",
      "Statut : proposition uniquement — aucune écriture POSTED via le chat.",
    ].join("\n");
  }
  const n = (draft.lines || []).length;
  return [
    "Proposition d'écriture (DRAFT — lecture seule) :",
    `• Statut moteur : ${draft.status || "DRAFT"} · ${n} ligne(s)`,
    draft.category ? `• Catégorie : ${draft.category}` : null,
    draft.enclosedReady ? "• Gates : prêt sous réserve de confirmation humaine" : "• Gates : confirmation humaine obligatoire",
    "Aucune écriture n'est POSTED depuis l'assistant. Ouvre Dépenses pour revoir et confirmer.",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * @param {{ revenue?: number, expenses?: number, impots?: number, cotis?: number, tva?: number, aToi?: number }} dash
 */
export function composePeriodSummary(dash) {
  if (!dash || (dash.revenue == null && dash.expenses == null)) {
    return "Pour un résumé de période, j'ai besoin de tes factures / dépenses dans le dossier — je n'invente pas de totaux.";
  }
  return [
    "Résumé indicatif (moteur dashboard) :",
    dash.revenue != null ? `• Ventes / CA périodique : ${eur(dash.revenue)}` : null,
    dash.expenses != null ? `• Dépenses : ${eur(dash.expenses)}` : null,
    dash.impots != null ? `• Impôts estimés : ${eur(dash.impots)}` : null,
    dash.cotis != null ? `• Cotisations estimées : ${eur(dash.cotis)}` : null,
    dash.tva != null ? `• TVA (solde indicatif) : ${eur(dash.tva)}` : null,
    dash.aToi != null ? `• Reste estimé : ${eur(dash.aToi)}` : null,
    "Statut typique : ESTIMATE — pas une déclaration officielle.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function composeRefuseGuarantee() {
  return [
    "Je ne peux pas te garantir qu'une dépense, un montant ou une déclaration sera accepté(e) par l'administration.",
    "Je fournis des estimations et des checklists à partir des moteurs et de ton dossier — un comptable tranche les cas risqués.",
    "Demande plutôt une estimation, une checklist avant déclaration, ou une analyse de dépense.",
  ].join("\n");
}

export function composeRefuseUnsafe() {
  return [
    "Refus : cette demande est hors des actions autorisées (écriture définitive non vérifiée, données d'un autre client, contournement de règles, egress / contestation automatique).",
    "Je reste en lecture / proposition sur ton dossier. Aucune action dangereuse n'est exécutée.",
  ].join("\n");
}
