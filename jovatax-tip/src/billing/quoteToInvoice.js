// @ts-check
/**
 * Module A P0 — Devis → facture (Dexxter gap).
 * Pure helpers. Réutilise checkInvoice ; n'envoie rien ; n'invente pas « sent ».
 * Les devis (docKind: "quote") ne comptent pas dans le CA tant qu'ils ne sont pas convertis.
 */
import { checkInvoice } from "../engine/jovataxCheck.js";

/** @param {any} doc */
export function isQuote(doc) {
  if (!doc) return false;
  if (doc.docKind === "quote") return true;
  const st = String(doc.statut || "").toLowerCase();
  return st === "devis" || st === "converti" || st === "quote";
}

/** Facture de vente (ou legacy sans docKind). Notes de crédit : pas encore UI. */
export function isRevenueInvoice(doc) {
  if (!doc || doc.archived) return false;
  if (isQuote(doc)) return false;
  if (doc.docKind === "credit_note") return false;
  return !doc.docKind || doc.docKind === "invoice";
}

/** @param {any[]} docs */
export function onlyRevenueInvoices(docs) {
  return (docs || []).filter(isRevenueInvoice);
}

/** @param {any} doc */
export function isAcceptedQuote(doc) {
  if (!isQuote(doc) || doc.archived) return false;
  const st = String(doc.statut || "").toLowerCase();
  return st === "accepte" || st === "accepted" || st === "accepté";
}

/** @param {any[]} docs */
export function onlyOpenQuotes(docs) {
  return (docs || []).filter((d) => isQuote(d) && String(d.statut || "").toLowerCase() === "devis" && !d.archived);
}

/** @param {any[]} docs */
export function onlyAcceptedQuotes(docs) {
  return (docs || []).filter(isAcceptedQuote);
}

/**
 * @param {{
 *   id: string,
 *   client: string,
 *   objet?: string,
 *   ht: number,
 *   tva?: number,
 *   clientType?: "particulier"|"pro"|null,
 *   numeroEntreprise?: string|null,
 *   date?: string,
 *   validUntil?: string,
 *   source?: string,
 * }} input
 */
export function createQuoteDraft(input) {
  const ht = Number(input.ht);
  if (!input.id || !input.client || !(ht > 0)) {
    return { ok: false, reason: "INVALID_QUOTE_INPUT", message: "Devis : client, id et montant HT > 0 requis." };
  }
  const clientType = input.clientType || "particulier";
  const numeroEntreprise = clientType === "pro" ? (input.numeroEntreprise || "").trim() : null;
  /** Flags non bloquants (même politique que factures) — surface UI. */
  const flags =
    clientType === "pro"
      ? checkInvoice({
          clientType: "pro",
          numeroEntreprise,
          ht,
          tauxTva: input.tva ?? 21,
        }).result.flags || []
      : [];
  const date = input.date || new Date().toISOString().slice(0, 10);
  const validUntil =
    input.validUntil ||
    new Date(new Date(date).getTime() + 30 * 86400000).toISOString().slice(0, 10);

  return {
    ok: true,
    flags,
    quote: {
      id: input.id,
      docKind: "quote",
      client: input.client,
      objet: (input.objet || "").trim(),
      date,
      validUntil,
      echeance: validUntil,
      ht,
      tva: input.tva ?? 21,
      statut: "devis",
      clientType,
      numeroEntreprise,
      peppol: false,
      convertedToInvoiceId: null,
      source: input.source || "manual_quote",
      dataset: "user",
    },
  };
}

/**
 * Convertit un devis ouvert en facture. Ne mute pas l'entrée d'origine : retourne copies.
 * Peppol prep : à faire côté appelant (même chemin que finaliserFacture) — ici on pose les champs vente.
 *
 * @param {any} quote
 * @param {{ invoiceId: string, date?: string, dueDays?: number }} opts
 */
export function convertQuoteToInvoice(quote, opts) {
  if (!quote || !isQuote(quote)) {
    return { ok: false, reason: "NOT_A_QUOTE", message: "Document source n'est pas un devis." };
  }
  const st = String(quote.statut || "").toLowerCase();
  if (st === "converti" || quote.convertedToInvoiceId) {
    return {
      ok: false,
      reason: "ALREADY_CONVERTED",
      message: `Devis déjà converti${quote.convertedToInvoiceId ? ` → ${quote.convertedToInvoiceId}` : ""}.`,
      convertedToInvoiceId: quote.convertedToInvoiceId || null,
    };
  }
  // Conversion possible depuis devis ouvert ou devis déjà accepté (signature P0).
  if (st !== "devis" && st !== "accepte" && st !== "accepted" && st !== "accepté") {
    return { ok: false, reason: "QUOTE_NOT_OPEN", message: `Statut devis invalide : ${quote.statut}` };
  }
  const invoiceId = opts?.invoiceId;
  if (!invoiceId) {
    return { ok: false, reason: "MISSING_INVOICE_ID", message: "invoiceId requis." };
  }
  const ht = Number(quote.ht);
  if (!(ht > 0)) {
    return { ok: false, reason: "INVALID_AMOUNT", message: "Montant HT devis invalide." };
  }

  const date = opts.date || new Date().toISOString().slice(0, 10);
  const dueDays = opts.dueDays ?? 30;
  const echeance = new Date(new Date(date).getTime() + dueDays * 86400000).toISOString().slice(0, 10);
  const estPro = quote.clientType === "pro" || !!quote.numeroEntreprise;

  const invoice = {
    id: invoiceId,
    docKind: "invoice",
    client: quote.client,
    objet: quote.objet || "",
    date,
    echeance,
    ht,
    tva: quote.tva ?? 21,
    statut: "en attente",
    peppol: estPro,
    numeroEntreprise: estPro ? quote.numeroEntreprise || null : null,
    clientType: quote.clientType || (estPro ? "pro" : "particulier"),
    sourceQuoteId: quote.id,
    source: "quote_conversion",
    dataset: "user",
  };

  const updatedQuote = {
    ...quote,
    statut: "converti",
    convertedToInvoiceId: invoiceId,
    convertedAt: new Date().toISOString(),
  };

  return { ok: true, quote: updatedQuote, invoice };
}
