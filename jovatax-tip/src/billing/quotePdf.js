// @ts-check
/**
 * PDF devis — génération locale (0 dep npm), tampon signature + verrouillage.
 * Pas d'eIDAS : tampon manuscrit / écran uniquement.
 */

/**
 * @param {string} str
 */
function escapePdf(str) {
  return String(str ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/**
 * @param {number} n
 */
function eur(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  return `${v.toFixed(2)} EUR`;
}

/**
 * @param {{
 *   document: any,
 *   company?: { name?: string, vatNumber?: string, address?: string, email?: string },
 *   acceptance?: {
 *     signerName?: string,
 *     acceptedAt?: string,
 *     signaturePresent?: boolean,
 *     pdfLocked?: boolean,
 *     signatureMethod?: "handwritten_canvas"|"simple_accept",
 *   } | null,
 * }} input
 */
export function buildQuotePdfModel(input) {
  const doc = input.document;
  if (!doc?.id) {
    return { ok: false, reason: "NO_DOCUMENT", message: "Devis requis." };
  }
  if (doc.docKind && doc.docKind !== "quote") {
    const st = String(doc.statut || "").toLowerCase();
    if (st !== "devis" && st !== "accepte" && st !== "accepted" && st !== "accepté" && st !== "converti") {
      return { ok: false, reason: "NOT_A_QUOTE", message: "Document n'est pas un devis." };
    }
  }

  const rate = Number(doc.tva ?? 21) || 21;
  const ht = Math.abs(Number(doc.ht) || 0);
  const vat = Math.round(ht * (rate / 100) * 100) / 100;
  const ttc = ht + vat;
  const company = {
    name: input.company?.name || "Société (à compléter)",
    vatNumber: input.company?.vatNumber || "BE —",
    address: input.company?.address || "",
    email: input.company?.email || "",
  };
  const acceptance = input.acceptance || null;

  return {
    ok: true,
    kind: "quote",
    title: "DEVIS",
    number: doc.id,
    date: doc.date || "",
    validUntil: doc.validUntil || doc.echeance || "",
    company,
    client: {
      name: doc.client || "",
      vatNumber: doc.numeroEntreprise || "",
      type: doc.clientType || "",
    },
    amounts: { ht, vat, ttc, rate, currency: "EUR" },
    objet: doc.objet || "",
    statut: doc.statut || "devis",
    acceptance,
    mentions: [
      "Devis — hors chiffre d'affaires jusqu'à acceptation / conversion en facture.",
      "Acceptation manuscrite / à l'écran (pas de signature électronique qualifiée eIDAS).",
      "Document généré par Jovatax — informatif.",
    ],
  };
}

/**
 * @param {ReturnType<typeof buildQuotePdfModel>} model
 */
export function renderQuotePdf(model) {
  if (!model?.ok) return { ok: false, reason: model?.reason || "NO_MODEL", message: model?.message };

  const lines = [];
  lines.push(model.title);
  lines.push(`Numero: ${model.number}`);
  lines.push(`Date: ${model.date}`);
  if (model.validUntil) lines.push(`Valable jusqu'au: ${model.validUntil}`);
  lines.push(`Statut: ${model.statut}`);
  lines.push("");
  lines.push("--- Emmetteur ---");
  lines.push(model.company.name);
  lines.push(`TVA: ${model.company.vatNumber}`);
  if (model.company.address) lines.push(model.company.address);
  if (model.company.email) lines.push(model.company.email);
  lines.push("");
  lines.push("--- Client ---");
  lines.push(model.client.name || "—");
  if (model.client.vatNumber) lines.push(`TVA client: ${model.client.vatNumber}`);
  lines.push("");
  if (model.objet) lines.push(`Objet: ${model.objet}`);
  lines.push(`Base HTVA: ${eur(model.amounts.ht)}`);
  lines.push(`Taux TVA: ${model.amounts.rate} %`);
  lines.push(`TVA: ${eur(model.amounts.vat)}`);
  lines.push(`Total TVAC: ${eur(model.amounts.ttc)}`);
  lines.push("");

  if (model.acceptance) {
    lines.push("--- Acceptation ---");
    lines.push(`Signe par: ${model.acceptance.signerName || "—"}`);
    lines.push(`Le: ${model.acceptance.acceptedAt || "—"}`);
    lines.push(
      model.acceptance.signaturePresent
        ? "Signature manuscrite / ecran: presente"
        : "Signature: absente"
    );
    if (model.acceptance.pdfLocked) lines.push("PDF verrouille (contenu fige a l'acceptation).");
    const method =
      model.acceptance.signatureMethod === "simple_accept"
        ? "simple_accept (pas eIDAS)"
        : "handwritten_canvas (pas eIDAS)";
    lines.push(`Methode: ${method}.`);
    lines.push("");
  }

  lines.push("--- Mentions ---");
  for (const m of model.mentions) lines.push(`* ${m}`);

  const contentLines = lines
    .map((line, i) => `BT /F1 10 Tf 50 ${800 - i * 12} Td (${escapePdf(line)}) Tj ET`)
    .join("\n");

  const objects = [];
  objects.push("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj");
  objects.push("2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj");
  objects.push(
    "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj"
  );
  objects.push(`4 0 obj<< /Length ${contentLines.length} >>stream\n${contentLines}\nendstream endobj`);
  objects.push("5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj");

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return {
    ok: true,
    mime: "application/pdf",
    filename: `jovatax-devis-${model.number}.pdf`,
    content: pdf,
    encoding: "latin1_bytes_as_string",
    model,
  };
}

/**
 * @param {Parameters<typeof buildQuotePdfModel>[0]} input
 */
export function generateQuotePdf(input) {
  const model = buildQuotePdfModel(input);
  if (!model.ok) return model;
  return renderQuotePdf(model);
}
