// @ts-check
/**
 * Acceptation devis P0 — signature manuscrite / à l'écran ou acceptation simple.
 * Tampon identité + datetime + PDF verrouillé + trail (qui, devis, hash PDF).
 * Pas de fournisseur eIDAS. Pure helpers + crypto.subtle / node:crypto.
 * Gates plan/rôle : voir quoteSignatureAccess (appelant) — ce module reste tip-safe.
 */
import { isQuote, isAcceptedQuote } from "./quoteToInvoice.js";
import { generateQuotePdf } from "./quotePdf.js";
import { canViewQuoteHashTrail, quoteAcceptMode } from "./quoteSignatureAccess.js";

/**
 * @param {string} latin1
 * @returns {Promise<string>} hex sha-256
 */
export async function sha256Hex(latin1) {
  const bytes = new Uint8Array(latin1.length);
  for (let i = 0; i < latin1.length; i++) bytes[i] = latin1.charCodeAt(i) & 0xff;
  if (typeof globalThis.crypto?.subtle?.digest === "function") {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Node fallback (vitest / scripts)
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(Buffer.from(bytes)).digest("hex");
}

/**
 * Signature canvas non vide : data URL PNG/JPEG avec payload utile.
 * @param {string | null | undefined} dataUrl
 */
export function isUsableSignatureDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return false;
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(dataUrl)) return false;
  const b64 = dataUrl.split(",")[1] || "";
  // Canvas vide ≈ très petit ; seuil bas mais > header alone
  return b64.length >= 80;
}

/**
 * @typedef {{
 *   quoteId: string,
 *   signerName: string,
 *   signerUserId: string | null,
 *   signerEmail: string | null,
 *   acceptedAt: string,
 *   pdfHash: string,
 *   pdfFilename: string,
 *   signatureMethod: "handwritten_canvas"|"simple_accept",
 *   eidas: false,
 *   pdfLocked: true,
 * }} QuoteAcceptanceTrail
 */

/**
 * Accepte un devis ouvert.
 * - mode "canvas" (Plus+) : signature manuscrite / écran requise
 * - mode "simple" (Free/Starter) : bouton + nom, sans canvas
 * Ne mute pas l'entrée : retourne copies. PDF figé + hash (hash exposé UI seulement Pro+).
 *
 * @param {any} quote
 * @param {{
 *   signerName: string,
 *   signatureDataUrl?: string | null,
 *   signerUserId?: string | null,
 *   signerEmail?: string | null,
 *   acceptedAt?: string,
 *   company?: { name?: string, vatNumber?: string, address?: string, email?: string },
 *   plan?: string | null,
 *   mode?: "simple"|"canvas"|null,
 * }} opts
 */
export async function acceptQuoteWithSignature(quote, opts) {
  if (!quote || !isQuote(quote)) {
    return { ok: false, reason: "NOT_A_QUOTE", message: "Document source n'est pas un devis." };
  }
  if (isAcceptedQuote(quote) || quote.pdfLocked) {
    return {
      ok: false,
      reason: "ALREADY_ACCEPTED",
      message: `Devis déjà accepté${quote.acceptedAt ? ` le ${quote.acceptedAt}` : ""}.`,
    };
  }
  const st = String(quote.statut || "").toLowerCase();
  if (st === "converti" || quote.convertedToInvoiceId) {
    return {
      ok: false,
      reason: "ALREADY_CONVERTED",
      message: "Devis déjà converti — acceptation impossible.",
    };
  }
  if (st !== "devis") {
    return { ok: false, reason: "QUOTE_NOT_OPEN", message: `Statut devis invalide : ${quote.statut}` };
  }

  const signerName = String(opts?.signerName || "").trim();
  if (!signerName) {
    return { ok: false, reason: "MISSING_SIGNER", message: "Nom du signataire requis." };
  }

  const mode = opts?.mode || (opts?.plan != null ? quoteAcceptMode(opts.plan) : "canvas");
  /** @type {"handwritten_canvas"|"simple_accept"} */
  let signatureMethod = "handwritten_canvas";
  let signatureDataUrl = opts?.signatureDataUrl || null;

  if (mode === "simple") {
    signatureMethod = "simple_accept";
    signatureDataUrl = null;
  } else if (!isUsableSignatureDataUrl(opts?.signatureDataUrl)) {
    return {
      ok: false,
      reason: "MISSING_SIGNATURE",
      message: "Signature manuscrite / à l'écran requise.",
    };
  }

  const acceptedAt = opts.acceptedAt || new Date().toISOString();
  const acceptanceMeta = {
    signerName,
    acceptedAt,
    signaturePresent: signatureMethod === "handwritten_canvas",
    pdfLocked: true,
    /** @type {"handwritten_canvas"|"simple_accept"} */
    signatureMethod,
  };

  const pdf = generateQuotePdf({
    document: { ...quote, statut: "accepte" },
    company: opts.company,
    acceptance: acceptanceMeta,
  });
  if (!pdf.ok) {
    return { ok: false, reason: pdf.reason || "PDF_FAILED", message: pdf.message || "PDF devis impossible." };
  }

  const pdfHash = await sha256Hex(pdf.content);
  const exposeHashInHistory = opts?.plan == null || canViewQuoteHashTrail(opts.plan);

  /** @type {QuoteAcceptanceTrail} */
  const trail = {
    quoteId: quote.id,
    signerName,
    signerUserId: opts.signerUserId ?? null,
    signerEmail: opts.signerEmail ? String(opts.signerEmail).trim() || null : null,
    acceptedAt,
    pdfHash,
    pdfFilename: pdf.filename,
    signatureMethod,
    eidas: false,
    pdfLocked: true,
  };

  const acceptedQuote = {
    ...quote,
    statut: "accepte",
    acceptedAt,
    acceptedBy: signerName,
    signerUserId: trail.signerUserId,
    signerEmail: trail.signerEmail,
    signatureDataUrl,
    signatureMethod,
    eidas: false,
    pdfLocked: true,
    pdfHash,
    pdfFilename: pdf.filename,
    lockedPdfContent: pdf.content,
    // Trail always stored; UI exposes hash only when plan Pro+ (+ hide-grey legalDevChrome).
    acceptanceTrail: trail,
    history: [
      ...(quote.history || []),
      {
        at: acceptedAt,
        type: "quote_accepted",
        documentId: quote.id,
        detail: `Accepté par ${signerName}`,
        payload: {
          ...(exposeHashInHistory ? { pdfHash } : {}),
          signatureMethod,
          eidas: false,
        },
      },
    ],
  };

  return {
    ok: true,
    quote: acceptedQuote,
    trail,
    mode,
    pdf: {
      ok: true,
      mime: pdf.mime,
      filename: pdf.filename,
      content: pdf.content,
      hash: pdfHash,
      locked: true,
    },
  };
}

/**
 * Relit le PDF verrouillé d'un devis accepté (pas de régénération libre).
 * @param {any} quote
 */
export function getLockedQuotePdf(quote) {
  if (!quote?.pdfLocked || !quote.lockedPdfContent) {
    return { ok: false, reason: "NOT_LOCKED", message: "Aucun PDF verrouillé pour ce devis." };
  }
  return {
    ok: true,
    mime: "application/pdf",
    filename: quote.pdfFilename || `jovatax-devis-${quote.id}.pdf`,
    content: quote.lockedPdfContent,
    hash: quote.pdfHash || null,
    locked: true,
  };
}

/**
 * Trail d'acceptation (qui, quel devis, hash PDF) — lecture seule.
 * @param {any} quote
 * @returns {QuoteAcceptanceTrail | null}
 */
export function getAcceptanceTrail(quote) {
  if (!quote?.acceptanceTrail) return null;
  return quote.acceptanceTrail;
}
