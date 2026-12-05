// @ts-check
/**
 * A4.0 — GateEngine déterministe (G1–G10).
 * Décide confirm humain vs « enclosed-ready » — n'active PAS l'auto-post.
 * Montants / comptes : uniquement via moteurs existants (Accounting / VAT / Tax).
 */
import { createRun } from "../core/run.js";
import { round2 } from "../core/math.js";
import { assertBalanced } from "./assertBalanced.js";
import { findExpenseDuplicate } from "../../ocr/duplicates.js";
import { detectCategory } from "./accountingEngine.js";
import { expenseVat } from "./vatEngine.js";
import { checkDocument } from "../jovataxCheck.js";
import { allowedAccountsForChart, ACTIVE_CHART_DEFAULT } from "../pcmn/resolveChart.js";

/** Taux TVA belges autorisés (G4). */
export const BELGIAN_VAT_RATES = Object.freeze([0, 6, 12, 21]);

/** Catégories hors allowlist enclosed v1 (toujours confirm). */
export const ENCLOSED_BLOCKED_CATEGORIES = Object.freeze([
  "vehicule",
  "carburant",
  "restaurant",
  "prive",
]);

/** Catégories candidates enclosed (policy opt-in — jamais default global). */
export const ENCLOSED_SAFE_CATEGORIES = Object.freeze([
  "fournitures",
  "telecom",
  "logiciel",
  "energie",
  "assurance",
  "formation",
]);

/** Comptes PCMN simplifiés v1 (G8) — issus ACC_PLAN_COMPTABLE. */
export const ALLOWED_ACCOUNTS_V1 = Object.freeze([
  "604",
  "61",
  "61x",
  "62",
  "630",
  "2",
  "2x",
  "411",
  "451",
  "400",
  "440",
  "550",
  "700",
]);

/**
 * @typedef {Object} GateResult
 * @property {string} id
 * @property {boolean} pass
 * @property {string} [code]
 * @property {string} [message]
 */

/**
 * @typedef {Object} GateDocument
 * @property {string} [marchand]
 * @property {string} [note]
 * @property {string} [description]
 * @property {string} [date]
 * @property {number} [ttc]
 * @property {number|null} [ht]
 * @property {number|null} [tva]
 * @property {number} [tauxTva]
 * @property {string|null} [invoiceNumber]
 * @property {string|null} [vatNumber]
 * @property {string} [category]
 * @property {string} [categorie]
 * @property {number} [usagePro]
 * @property {boolean} [hasInvoice]
 * @property {boolean} [ocrAmbiguous]
 */

/**
 * @typedef {Object} GateEngineInput
 * @property {GateDocument} [document]  Champs facture/dépense (OCR ou confirmés)
 * @property {Array<{ account?: string, debit?: number, credit?: number }>} [lines]
 * @property {number|null} [ocrConfidence]
 * @property {boolean} [ocrAmbiguous]
 * @property {string} [engineRunId]
 * @property {string} [documentId]
 * @property {string} [fileHash]
 * @property {string[]} [seenFileHashes]
 * @property {any[]} [existingExpenses]
 * @property {boolean} [enclosedAutoPost]  Policy dossier (opt-in) — défaut false
 * @property {string[]} [enclosedCategoryAllowlist]
 * @property {string[]} [allowedAccounts]
 * @property {Set<string>|string[]} [postedKeys]  Clés métier déjà postées (G10)
 * @property {{ category?: string }} [fiscal]  Résultat classify / analyzeExpense
 * @property {import("../core/run.js").EngineResult | null} [vat]  Résultat expenseVat
 * @property {import("../core/run.js").EngineResult} [check]  Résultat checkDocument
 */

/**
 * Clé d'idempotence métier (G10).
 * @param {{ marchand?: string, vatNumber?: string, invoiceNumber?: string, date?: string, ttc?: number }} doc
 */
export function businessPostingKey(doc = {}) {
  const supplier = String(doc.vatNumber || doc.marchand || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  const inv = String(doc.invoiceNumber || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  const date = String(doc.date || "").slice(0, 10);
  const ttc = round2(Number(doc.ttc) || 0).toFixed(2);
  return `${supplier}|${inv}|${date}|${ttc}`;
}

/**
 * Évalue les gates G1–G10. N'écrit rien au ledger.
 * @param {GateEngineInput} input
 * @param {{ taxYear?: number, profile?: any, ocrConfidenceThreshold?: number }} [opts]
 */
export function evaluateGates(input = {}, opts = {}) {
  const run = createRun("GateEngine", input, opts);
  const doc = input.document || {};
  const threshold = opts.ocrConfidenceThreshold ?? 0.92;
  /** @type {GateResult[]} */
  const gateResults = [];

  const check =
    input.check ||
    checkDocument(
      {
        marchand: doc.marchand,
        note: doc.note || doc.description,
        categorie: doc.category || doc.categorie,
        date: doc.date,
        ttc: doc.ttc,
        tva: doc.tva ?? undefined,
        tauxTva: doc.tauxTva,
        hasInvoice: doc.hasInvoice !== false,
        invoiceNumber: doc.invoiceNumber ?? undefined,
      },
      { existing: input.existingExpenses || [] },
      opts
    );

  /** @type {import("../core/run.js").EngineResult | null} */
  const vat =
    input.vat ||
    (doc.ttc != null
      ? expenseVat(
          {
            ttc: doc.ttc,
            tva: doc.tva ?? undefined,
            tauxTva: doc.tauxTva ?? 21,
            categorie: doc.category || doc.note || doc.marchand,
            hasInvoice: doc.hasInvoice !== false,
            usagePro: doc.usagePro ?? 1,
          },
          opts
        )
      : null);

  const category =
    input.fiscal?.category ||
    /** @type {{ category?: string }} */ (check.result)?.category ||
    detectCategory(`${doc.category || ""} ${doc.note || ""} ${doc.marchand || ""}`).category;

  // G1 — Extraction OCR
  const conf = input.ocrConfidence;
  const ambiguous = input.ocrAmbiguous === true || doc.ocrAmbiguous === true;
  const g1Pass =
    conf == null
      ? true // saisie manuelle / confirmée sans OCR
      : Number(conf) >= threshold && !ambiguous;
  gateResults.push({
    id: "G1",
    pass: g1Pass,
    code: g1Pass ? undefined : "OCR_LOW_CONFIDENCE",
    message: g1Pass
      ? undefined
      : `Confiance OCR ${conf ?? "n/a"} < ${threshold} ou ambigu.`,
  });

  // G2 — Champs requis
  const missing = [];
  if (!doc.marchand) missing.push("fournisseur");
  if (!doc.date) missing.push("date");
  if (!(Number(doc.ttc) > 0)) missing.push("TTC");
  if (doc.tva == null && doc.tauxTva == null) missing.push("TVA/taux");
  if (!doc.invoiceNumber) missing.push("n° facture");
  const g2Pass = missing.length === 0;
  gateResults.push({
    id: "G2",
    pass: g2Pass,
    code: g2Pass ? undefined : "MISSING_FIELDS",
    message: g2Pass ? undefined : `Champs manquants : ${missing.join(", ")}.`,
  });

  // G3 — Cohérence HT + TVA = TTC
  const ht = Number(doc.ht);
  const tvaAmt = Number(doc.tva);
  const ttc = Number(doc.ttc);
  let g3Pass = true;
  let g3Msg;
  if (Number.isFinite(ht) && Number.isFinite(tvaAmt) && Number.isFinite(ttc) && ttc > 0) {
    // Comparer l'écart déjà arrondi au centime (évite faux fail FP à 0,01).
    g3Pass = round2(Math.abs(round2(ht + tvaAmt) - round2(ttc))) <= 0.01;
    if (!g3Pass) g3Msg = `HT (${ht}) + TVA (${tvaAmt}) ≠ TTC (${ttc}).`;
  } else if (!(ttc > 0)) {
    g3Pass = false;
    g3Msg = "Montants incomplets pour contrôle HT/TVA/TTC.";
  }
  gateResults.push({
    id: "G3",
    pass: g3Pass,
    code: g3Pass ? undefined : "AMOUNT_INCOHERENT",
    message: g3Msg,
  });

  // G4 — TVA
  const rate = doc.tauxTva ?? 21;
  const vatStatus = vat?.confidence?.status;
  const checkFlags =
    /** @type {{ flags?: Array<{ code: string }> }} */ (check.result)?.flags || [];
  const vatIncoherent = checkFlags.some((f) => f.code === "VAT_INCOHERENT");
  const g4Pass =
    BELGIAN_VAT_RATES.includes(Number(rate)) &&
    !vatIncoherent &&
    vatStatus !== "ACCOUNTANT_REQUIRED";
  gateResults.push({
    id: "G4",
    pass: g4Pass,
    code: g4Pass ? undefined : "VAT_GATE_FAIL",
    message: g4Pass
      ? undefined
      : vatIncoherent
        ? "Flag VAT_INCOHERENT."
        : vatStatus === "ACCOUNTANT_REQUIRED"
          ? "expenseVat ACCOUNTANT_REQUIRED."
          : `Taux TVA ${rate} hors {0,6,12,21}.`,
  });

  // G5 — Classification
  const unusual = checkFlags.some((f) => f.code === "UNUSUAL_CATEGORY");
  const g5Pass = Boolean(category) && category !== "autre" && !unusual;
  gateResults.push({
    id: "G5",
    pass: g5Pass,
    code: g5Pass ? undefined : "CLASSIFICATION_UNSAFE",
    message: g5Pass
      ? undefined
      : unusual
        ? "UNUSUAL_CATEGORY."
        : `Catégorie non fiable (${category || "absente"}).`,
  });

  // G6 — Doublon
  const dup =
    input.existingExpenses != null
      ? findExpenseDuplicate(
          {
            invoiceNumber: doc.invoiceNumber,
            marchand: doc.marchand,
            date: doc.date,
            ttc: doc.ttc,
          },
          input.existingExpenses
        )
      : { isDuplicate: false, match: null, reason: null };
  const hashDup =
    input.fileHash &&
    Array.isArray(input.seenFileHashes) &&
    input.seenFileHashes.includes(input.fileHash);
  const g6Pass = !dup.isDuplicate && !hashDup;
  gateResults.push({
    id: "G6",
    pass: g6Pass,
    code: g6Pass ? undefined : "DUPLICATE",
    message: g6Pass
      ? undefined
      : hashDup
        ? "Hash fichier déjà vu."
        : dup.reason || "Doublon détecté.",
  });

  // G7 — Équilibre
  const bal = assertBalanced(input.lines || []);
  gateResults.push({
    id: "G7",
    pass: bal.ok,
    code: bal.ok ? undefined : "UNBALANCED",
    message: bal.message,
  });

  // G8 — Plan comptable : allowlist dérivée du chart actif (ou override explicite)
  const chartAllow =
    input.allowedAccounts ||
    allowedAccountsForChart(/** @type {any} */ (input).chartVersionId || ACTIVE_CHART_DEFAULT) ||
    ALLOWED_ACCOUNTS_V1;
  const allowed = new Set(chartAllow);
  const badAccounts = (input.lines || [])
    .map((l) => String(l.account || ""))
    .filter((a) => a && !accountAllowed(a, allowed));
  const g8Pass = badAccounts.length === 0 && (input.lines || []).length > 0;
  gateResults.push({
    id: "G8",
    pass: g8Pass,
    code: g8Pass ? undefined : "ACCOUNT_NOT_IN_PLAN",
    message: g8Pass
      ? undefined
      : badAccounts.length
        ? `Comptes hors plan : ${[...new Set(badAccounts)].join(", ")}.`
        : "Pas de lignes / comptes.",
  });

  // G9 — Policy enclosed (opt-in) — évalué mais auto-post NON activé
  const allowlist = input.enclosedCategoryAllowlist || [...ENCLOSED_SAFE_CATEGORIES];
  const g9Pass =
    input.enclosedAutoPost === true &&
    allowlist.includes(category) &&
    !ENCLOSED_BLOCKED_CATEGORIES.includes(category);
  gateResults.push({
    id: "G9",
    pass: g9Pass,
    code: g9Pass ? undefined : "ENCLOSED_POLICY_OFF",
    message: g9Pass
      ? undefined
      : input.enclosedAutoPost !== true
        ? "enclosedAutoPost désactivé (défaut sûr = confirm)."
        : `Catégorie ${category} hors allowlist enclosed.`,
  });

  // G10 — Idempotence
  const key = businessPostingKey(doc);
  const posted = input.postedKeys
    ? input.postedKeys instanceof Set
      ? input.postedKeys
      : new Set(input.postedKeys)
    : new Set();
  const g10Pass = !posted.has(key);
  gateResults.push({
    id: "G10",
    pass: g10Pass,
    code: g10Pass ? undefined : "IDEMPOTENCY_HIT",
    message: g10Pass ? undefined : `Clé métier déjà postée : ${key}.`,
  });

  const allPass = gateResults.every((g) => g.pass);
  const confirmRequired = !allPass || !g9Pass;
  /** Enclosed ready = tous les gates passent y compris G9 — auto-post reste OFF. */
  const enclosedReady = allPass;

  run.step("gates_passed", gateResults.filter((g) => g.pass).map((g) => g.id).join(","));
  run.step("confirm_required", confirmRequired);

  return run.finish({
    gateResults,
    allPass,
    confirmRequired: true, // A4 draft : toujours confirm tant que enclosed non GO
    enclosedReady,
    enclosedAutoPostActive: false, // EXPLICITE : jamais auto-post dans A4 draft
    businessKey: key,
    category,
    engineRunId: input.engineRunId || null,
    documentId: input.documentId || null,
    checkTraceId: check.traceId,
    vatTraceId: vat?.traceId || null,
  });
}

/**
 * @param {string} account
 * @param {Set<string>} allowed
 */
function accountAllowed(account, allowed) {
  if (allowed.has(account)) return true;
  // préfixes immobilisations 2x
  if (account.startsWith("2") && (allowed.has("2") || allowed.has("2x"))) return true;
  if (account.startsWith("61") && (allowed.has("61") || allowed.has("61x"))) return true;
  return false;
}
