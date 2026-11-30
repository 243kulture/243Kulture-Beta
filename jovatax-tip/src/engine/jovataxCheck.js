// @ts-check
import { createRun } from "./core/run.js";
import { round2 } from "./core/math.js";
import { detectCategory } from "./engines/accountingEngine.js";
import { analyzeExpense } from "./taxEngine.js";

/**
 * @typedef {Object} CheckFlag
 * @property {"MISSING_FIELD"|"UNUSUAL_CATEGORY"|"VAT_INCOHERENT"|"DUPLICATE"|"PRIVATE_USE"|"VAT_LIMITATION"|"NO_INVOICE"|"CLIENT_VAT_NUMBER"} code
 * @property {"info"|"warning"} severity
 * @property {string} message
 * @property {string} [field]
 */

const REQUIRED_EXPENSE = [["marchand", "le fournisseur"], ["date", "la date"], ["ttc", "le montant"], ["tva", "le montant de TVA"]];

/**
 * Checks a scanned or encoded expense document. Never blocks the document: it is always accepted, with flags.
 * @param {{ marchand?: string, note?: string, categorie?: string, date?: string, ttc?: number, tva?: number, tauxTva?: number, hasInvoice?: boolean, usagePro?: number, numeroEntreprise?: string, invoiceNumber?: string }} doc
 * @param {{ existing?: any[] }} [ctx]
 */
export function checkDocument(doc, ctx = {}, opts = {}) {
  const run = createRun("JovataxCheck", doc, opts);
  /** @type {CheckFlag[]} */
  const flags = [];
  run.rule("INV_MENTIONS_JOURNAL");

  REQUIRED_EXPENSE.forEach(([k, label]) => {
    if (doc[k] === undefined || doc[k] === null || doc[k] === "") {
      flags.push({ code: "MISSING_FIELD", severity: "warning", field: k, message: `Il manque ${label}.` });
      run.missing({ field: `document.${k}`, question: `Peux-tu compléter ${label} ?` });
    }
  });

  if (doc.ttc && doc.tva !== undefined && doc.ttc > doc.tva) {
    const rates = run.rule("VAT_TAUX_BELGES").rates;
    const implied = (doc.tva / (doc.ttc - doc.tva)) * 100;
    const nearest = rates.reduce((b, r) => (Math.abs(r - implied) < Math.abs(b - implied) ? r : b), rates[0]);
    if (Math.abs(nearest - implied) > 0.6) {
      flags.push({ code: "VAT_INCOHERENT", severity: "warning", message: `La TVA lue (${round2(doc.tva)} €) ne correspond à aucun taux belge (${round2(implied)} %).` });
      run.raise("ACCOUNTANT_REQUIRED", "TVA du document incohérente.");
    }
  }

  const text = `${doc.categorie || ""} ${doc.note || ""} ${doc.marchand || ""}`;
  const own = detectCategory(`${doc.categorie || ""} ${doc.note || ""}`);
  const det = own.detected ? own : detectCategory(text);
  run.rule("EXP_CATEGORIES");
  const history = (ctx.existing || []).filter((e) => e.marchand && doc.marchand && e.marchand.toLowerCase() === doc.marchand.toLowerCase());
  if (history.length) {
    const usual = detectCategory(`${history[0].categorie || ""} ${history[0].note || ""}`).category;
    if (usual !== det.category) flags.push({ code: "UNUSUAL_CATEGORY", severity: "info", message: `Catégorie inhabituelle pour ${doc.marchand} (d'habitude : ${usual}).` });
  } else if (!det.detected) {
    flags.push({ code: "UNUSUAL_CATEGORY", severity: "info", message: "Catégorie non reconnue : vérifie le classement." });
  }
  if (det.category === "prive") {
    run.rule("ACC_USAGE_PRIVE_EXCLU");
    flags.push({ code: "PRIVATE_USE", severity: "warning", message: "Cette dépense semble privée : elle ne sera pas déduite." });
  }
  if (["restaurant", "carburant", "vehicule"].includes(det.category)) {
    run.rule("VAT_LIMITATIONS_SPECIFIQUES");
    flags.push({ code: "VAT_LIMITATION", severity: "info", message: "Déduction limitée possible pour ce type de dépense." });
  }
  if (doc.hasInvoice === false) {
    run.rule("VAT_DEDUCTION_FACTURE");
    flags.push({ code: "NO_INVOICE", severity: "warning", message: "Sans facture, la TVA n'est pas récupérable. Garde au moins le ticket." });
  }

  const day = (d) => (d ? new Date(`${d}T00:00:00Z`).getTime() / 86400000 : NaN);
  const normInv = (s) =>
    String(s || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  const docNum = normInv(doc.invoiceNumber);
  const dup = (ctx.existing || []).find((e) => {
    if (!(e.marchand && doc.marchand && e.marchand.toLowerCase() === doc.marchand.toLowerCase())) return false;
    if (Math.abs(e.ttc - (doc.ttc || 0)) >= 0.01) return false;
    const eNum = normInv(e.invoiceNumber);
    if (docNum && eNum && docNum === eNum && (e.date || "").slice(0, 10) === (doc.date || "").slice(0, 10)) return true;
    return Math.abs(day(e.date) - day(doc.date)) <= 3;
  });
  if (dup) {
    flags.push({ code: "DUPLICATE", severity: "warning", message: `Doublon possible avec ${dup.id || "une dépense existante"} du ${dup.date}.` });
    run.raise("ESTIMATE", "Doublon possible.");
  }

  run.rule("EXP_JUSTIFICATIF");
  return run.finish({
    accepted: true,
    blocking: false,
    status: flags.some((f) => f.severity === "warning") ? "a_verifier" : "ok",
    category: det.category,
    flags,
  });
}

/** Checks on an outgoing invoice before sending. */
export function checkInvoice(inv, opts = {}) {
  const run = createRun("JovataxCheck.invoice", inv, opts);
  /** @type {CheckFlag[]} */
  const flags = [];
  run.rule("INV_NUMERO_ENTREPRISE");
  const re = /^BE0\d{3}\.?\d{3}\.?\d{3}$/;
  if (inv.clientType === "pro" && !re.test((inv.numeroEntreprise || "").trim().toUpperCase())) {
    flags.push({ code: "CLIENT_VAT_NUMBER", severity: "warning", message: "Numéro d'entreprise du client à compléter (BE0123.456.789)." });
  }
  if (inv.clientType === "pro") run.rule("INV_PEPPOL_B2B");
  if (![0, 6, 12, 21].includes(inv.tauxTva ?? 21)) flags.push({ code: "VAT_INCOHERENT", severity: "warning", message: "Taux de TVA inhabituel." });
  return run.finish({ accepted: true, blocking: false, flags });
}

/**
 * Contrôle complet dépense : scan/saisie + catégorie + TVA + impact fiscal (moteurs existants).
 * L'OCR (src/ocr) préremplit les champs ; ce contrôle ne lit jamais le fichier lui-même.
 * @param {Parameters<typeof checkDocument>[0]} doc
 * @param {{ existing?: any[], marginalRate?: number, profile?: any }} [ctx]
 */
export function checkExpenseFull(doc, ctx = {}, opts = {}) {
  const base = checkDocument(doc, ctx, opts);
  const category = base.result.category;
  const fiscal = analyzeExpense(
    {
      marchand: doc.marchand,
      note: doc.note,
      categorie: doc.categorie || category,
      ttc: doc.ttc,
      tva: doc.tva,
      tauxTva: doc.tauxTva,
      hasInvoice: doc.hasInvoice ?? true,
      usagePro: doc.usagePro,
    },
    { marginalRate: ctx.marginalRate, profile: ctx.profile },
    opts
  );

  const explanations = [];
  explanations.push(`Catégorie retenue : ${category}.`);
  if (fiscal.result.verdict === "non") explanations.push("Déductibilité fiscale : non (usage privé ou non professionnel).");
  else if (fiscal.result.verdict === "partiel") explanations.push("Déductibilité partielle selon le type de dépense.");
  else explanations.push("Déductibilité probable sous conditions (lien pro, justificatif).");
  if (fiscal.result.vatRecoverable != null) {
    explanations.push(`TVA récupérable estimée : ${round2(fiscal.result.vatRecoverable)} €.`);
  }
  if (fiscal.result.taxSaving != null) {
    explanations.push(`Économie d'impôt indicative : ${round2(fiscal.result.taxSaving)} €.`);
  }

  const status = fiscal.confidence?.status || base.confidence?.status || "ESTIMATE";
  return {
    ...base,
    result: {
      ...base.result,
      fiscalImpact: fiscal.result,
      explanations,
      overallStatus: status,
    },
    confidence: fiscal.confidence?.status === "MISSING_INFORMATION" ? fiscal.confidence : base.confidence,
  };
}
