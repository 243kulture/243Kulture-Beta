// @ts-check

const BELGIAN_RATES = [21, 12, 6, 0];

/**
 * Deterministic Belgian invoice/ticket field extraction from raw OCR/PDF text.
 * Does not invent fiscal rules — only pattern matching + arithmetic coherence.
 *
 * @param {string} text
 * @returns {{
 *   fields: {
 *     supplier: string|null,
 *     invoiceNumber: string|null,
 *     date: string|null,
 *     dueDate: string|null,
 *     ht: number|null,
 *     tva: number|null,
 *     tauxTva: number|null,
 *     ttc: number|null,
 *     currency: string,
 *     vatNumber: string|null,
 *     description: string|null,
 *     lines: Array<{ description: string, amount: number|null }>
 *   },
 *   fieldConfidence: Record<string, number>,
 *   confidence: number,
 *   ambiguous: boolean,
 *   needsUserConfirmation: boolean,
 *   warnings: string[]
 * }}
 */
export function parseInvoiceText(text) {
  const raw = String(text || "").replace(/\r/g, "");
  const lines = raw
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const joined = lines.join("\n");
  /** @type {string[]} */
  const warnings = [];
  /** @type {Record<string, number>} */
  const fieldConfidence = {};

  const vatNumber = matchVat(joined);
  fieldConfidence.vatNumber = vatNumber ? 0.92 : 0;

  const invoiceNumber = matchInvoiceNumber(joined);
  fieldConfidence.invoiceNumber = invoiceNumber ? 0.88 : 0;

  const date = matchDate(joined, /(?:date\s*(?:de\s*)?(?:facture|ticket)|factur[ée]\s*le|invoice\s*date)\s*[:\s]*([0-3]?\d[./-][01]?\d[./-]\d{2,4})/i)
    || matchDate(joined, /\b([0-3]?\d[./-][01]?\d[./-](?:20)?\d{2})\b/);
  fieldConfidence.date = date ? 0.85 : 0;

  const dueDate = matchDate(joined, /(?:échéance|echeance|due\s*date|à\s*payer\s*avant)\s*[:\s]*([0-3]?\d[./-][01]?\d[./-]\d{2,4})/i);
  fieldConfidence.dueDate = dueDate ? 0.8 : 0;

  const currency = /\bUSD\b|\$/.test(joined) && !/\bEUR\b|€/.test(joined) ? "USD" : "EUR";
  fieldConfidence.currency = 0.95;

  const amounts = extractAmounts(joined);
  let ht = amounts.ht;
  let tva = amounts.tva;
  let ttc = amounts.ttc;
  let tauxTva = amounts.tauxTva;

  if (ht != null) fieldConfidence.ht = amounts.conf.ht;
  if (tva != null) fieldConfidence.tva = amounts.conf.tva;
  if (ttc != null) fieldConfidence.ttc = amounts.conf.ttc;
  if (tauxTva != null) fieldConfidence.tauxTva = amounts.conf.tauxTva;

  // Coherence: derive missing amount from others when possible
  if (ttc != null && ht != null && tva == null) {
    tva = round2(ttc - ht);
    fieldConfidence.tva = Math.min(fieldConfidence.ht || 0.7, fieldConfidence.ttc || 0.7) * 0.9;
  }
  if (ttc != null && tva != null && ht == null) {
    ht = round2(ttc - tva);
    fieldConfidence.ht = Math.min(fieldConfidence.tva || 0.7, fieldConfidence.ttc || 0.7) * 0.9;
  }
  if (ht != null && tva != null && ttc == null) {
    ttc = round2(ht + tva);
    fieldConfidence.ttc = Math.min(fieldConfidence.ht || 0.7, fieldConfidence.tva || 0.7) * 0.9;
  }
  if (tauxTva == null && ht != null && tva != null && ht > 0) {
    const implied = (tva / ht) * 100;
    const nearest = BELGIAN_RATES.reduce((b, r) => (Math.abs(r - implied) < Math.abs(b - implied) ? r : b), 21);
    if (Math.abs(nearest - implied) <= 0.8) {
      tauxTva = nearest;
      fieldConfidence.tauxTva = 0.82;
    } else {
      warnings.push(`Taux TVA implicite (${round2(implied)} %) hors taux belges standards.`);
      fieldConfidence.tauxTva = 0.35;
    }
  }
  if (tauxTva == null && ttc != null && tva != null && ttc > tva) {
    const base = ttc - tva;
    const implied = base > 0 ? (tva / base) * 100 : NaN;
    const nearest = BELGIAN_RATES.reduce((b, r) => (Math.abs(r - implied) < Math.abs(b - implied) ? r : b), 21);
    if (Number.isFinite(implied) && Math.abs(nearest - implied) <= 0.8) {
      tauxTva = nearest;
      fieldConfidence.tauxTva = 0.8;
    }
  }

  const supplier = matchSupplier(lines, vatNumber);
  fieldConfidence.supplier = supplier ? 0.75 : 0;

  const description = matchDescription(joined, lines);
  fieldConfidence.description = description ? 0.55 : 0;

  const lineItems = matchLines(lines);
  fieldConfidence.lines = lineItems.length ? 0.5 : 0;

  if (ht != null && tva != null && ttc != null) {
    const sum = round2(ht + tva);
    if (Math.abs(sum - ttc) > 0.05) {
      warnings.push(`Incohérence HT+TVA (${sum}) ≠ TTC (${ttc}).`);
      fieldConfidence.ttc = Math.min(fieldConfidence.ttc || 0.5, 0.4);
      fieldConfidence.ht = Math.min(fieldConfidence.ht || 0.5, 0.4);
    }
  }

  const coreKeys = ["supplier", "ttc", "date", "tauxTva"];
  const coreScores = coreKeys.map((k) => fieldConfidence[k] || 0);
  const filledCore = coreScores.filter((s) => s > 0).length;
  const confidence = clamp(
    coreScores.reduce((a, b) => a + b, 0) / coreKeys.length +
      (invoiceNumber ? 0.05 : 0) +
      (vatNumber ? 0.05 : 0) -
      warnings.length * 0.08,
    0,
    1
  );

  const ambiguous =
    confidence < 0.72 ||
    filledCore < 3 ||
    warnings.length > 0 ||
    (ttc == null && ht == null);

  return {
    fields: {
      supplier,
      invoiceNumber,
      date,
      dueDate,
      ht,
      tva,
      tauxTva,
      ttc,
      currency,
      vatNumber,
      description,
      lines: lineItems,
    },
    fieldConfidence,
    confidence: round2(confidence),
    ambiguous,
    needsUserConfirmation: ambiguous || confidence < 0.85,
    warnings,
  };
}

/** @param {string} text */
function matchVat(text) {
  const m = text.match(/\bBE\s*0?\s*(\d{3})[.\s]?(\d{3})[.\s]?(\d{3})\b/i);
  if (!m) return null;
  return `BE0${m[1]}.${m[2]}.${m[3]}`;
}

/** @param {string} text */
function matchInvoiceNumber(text) {
  const patterns = [
    /(?:n[°o]|num(?:éro|ero)?|facture|invoice|ticket)\s*[:#]?\s*([A-Z]{0,3}[-/]?\d{3,}[A-Z0-9/-]*)/i,
    /\b(FAC[-/]?\d{4,}[-/]?\d+)\b/i,
    /\b(INV[-/]?\d{4,}[-/]?\d+)\b/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1].trim();
  }
  return null;
}

/**
 * @param {string} text
 * @param {RegExp} re
 */
function matchDate(text, re) {
  const m = text.match(re);
  if (!m) return null;
  return toIsoDate(m[1]);
}

/** @param {string} s */
function toIsoDate(s) {
  const parts = s.replace(/-/g, "/").replace(/\./g, "/").split("/");
  if (parts.length !== 3) return null;
  let [d, mo, y] = parts.map((x) => parseInt(x, 10));
  if (y < 100) y += 2000;
  if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 2000)) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** @param {string} text */
function extractAmounts(text) {
  /** @type {{ ht: number|null, tva: number|null, ttc: number|null, tauxTva: number|null, conf: Record<string, number> }} */
  const out = { ht: null, tva: null, ttc: null, tauxTva: null, conf: {} };
  const money = (labelRe) => {
    const re = new RegExp(labelRe.source + String.raw`\s*[:\s]*([0-9]+[.,][0-9]{2})\s*(?:€|EUR)?`, labelRe.flags.includes("i") ? "i" : "");
    const m = text.match(re);
    return m ? parseMoney(m[1]) : null;
  };

  out.ttc = money(/(?:total\s*ttc|montant\s*ttc|total\s*à\s*payer|amount\s*due|total\s*tvac|payé)/i);
  if (out.ttc != null) out.conf.ttc = 0.9;
  out.ht = money(/(?:total\s*ht(?:va)?|montant\s*ht(?:va)?|hors\s*tva|base\s*htva|subtotal|sous[- ]total)/i);
  if (out.ht != null) out.conf.ht = 0.88;
  out.tva = money(/(?:total\s*tva|montant\s*tva|tva\s*(?:21|12|6)\s*%|vat\s*amount)/i);
  if (out.tva == null) out.tva = money(/(?:^|\n)\s*tva\b/i);
  if (out.tva != null) out.conf.tva = 0.85;

  const rateM = text.match(/(?:tva|vat)\s*(?:à|au|@)?\s*(21|12|6|0)\s*%/i);
  if (rateM) {
    out.tauxTva = Number(rateM[1]);
    out.conf.tauxTva = 0.9;
  }

  if (out.ttc == null) {
    // last money-looking total on a "TOTAL" line
    const totalLine = text.match(/total[^\n]{0,40}?([0-9]+[.,][0-9]{2})/i);
    if (totalLine) {
      out.ttc = parseMoney(totalLine[1]);
      out.conf.ttc = 0.55;
    }
  }
  return out;
}

/** @param {string} s */
function parseMoney(s) {
  const n = parseFloat(String(s).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? round2(n) : null;
}

/**
 * @param {string[]} lines
 * @param {string|null} vatNumber
 */
function matchSupplier(lines, vatNumber) {
  const skip = /^(facture|invoice|ticket|date|tva|total|btw|page|tel|iban|bic|merci|conditions|client|objet|rue|avenue)/i;
  for (const line of lines.slice(0, 12)) {
    if (skip.test(line)) continue;
    if (/^BE0?\d/i.test(line)) continue;
    if (/^\d+[.,]\d{2}/.test(line)) continue;
    if (line.length < 3 || line.length > 60) continue;
    if (/^[A-Z0-9 .,'&-]{3,}$/i.test(line)) return line.replace(/\s+/g, " ").trim();
  }
  // Flat single-line PDF extract: "BUREAUPLUS SPRL Rue de … BE0123…"
  const flat = lines.join(" ");
  const company = flat.match(/\b([A-Z][A-Za-z0-9 &'.,-]{2,40}?\s(?:SPRL|SRL|SA|BVBA|BV|NV|ASBL|SCRL))\b/);
  if (company) return company[1].replace(/\s+/g, " ").trim();
  if (vatNumber) {
    const idx = lines.findIndex((l) =>
      l
        .replace(/\s/g, "")
        .toUpperCase()
        .includes(vatNumber.replace(/\./g, ""))
    );
    if (idx > 0) return lines[idx - 1];
  }
  return null;
}

/**
 * @param {string} joined
 * @param {string[]} lines
 */
function matchDescription(joined, lines) {
  const m = joined.match(/(?:objet|description|libellé|libelle|nature)\s*[:\s]+([^\n]{3,80?}?)(?:\s+(?:Ligne|Total|TVA|HTVA|Date|Client)\b|$)/i);
  if (m) return m[1].trim().slice(0, 80);
  const candidate = lines.find((l) => /(?:abonnement|logiciel|matériel|materiel|prestation|honoraire|repas|carburant|fourniture)/i.test(l));
  if (!candidate) return null;
  return candidate.replace(/^(?:objet|description)\s*[:\s]+/i, "").trim().slice(0, 80);
}

/** @param {string[]} lines */
function matchLines(lines) {
  /** @type {Array<{ description: string, amount: number|null }>} */
  const items = [];
  for (const line of lines) {
    const m = line.match(/^(.{3,50}?)\s+([0-9]+[.,][0-9]{2})\s*(?:€|EUR)?$/);
    if (!m) continue;
    if (/total|tva|htva|sous/i.test(m[1])) continue;
    items.push({ description: m[1].trim(), amount: parseMoney(m[2]) });
    if (items.length >= 8) break;
  }
  return items;
}

/** @param {number} n */
function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * @param {number} n
 * @param {number} lo
 * @param {number} hi
 */
function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}
