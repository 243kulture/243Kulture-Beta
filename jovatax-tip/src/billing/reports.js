// @ts-check
import { catalogCanUse, normalizePlan } from "./planCatalog.js";
import { getSupabase } from "../lib/supabase.js";

/**
 * Rapports Excel (CSV UTF-8) + PDF téléchargeables depuis données user.
 * Pas une déclaration officielle. Métadonnées : période, sources, limites.
 */

/**
 * @param {{ plan: string, period: { from: string, to: string }, factures?: any[], depenses?: any[], profile?: any, sources?: string[] }} input
 */
export function buildReportDataset(input) {
  if (!catalogCanUse(input.plan, "reports_basic") && !catalogCanUse(input.plan, "reports_excel_pdf")) {
    return { ok: false, reason: "PLAN_REQUIRED", message: "Rapports réservés à Standard Plus / Pro+." };
  }
  const factures = input.factures || [];
  const depenses = input.depenses || [];
  const from = input.period?.from;
  const to = input.period?.to;
  const inPeriod = (d) => {
    if (!d) return true;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  };
  const inv = factures.filter((f) => inPeriod(f.date || f.issueDate));
  const exp = depenses.filter((d) => inPeriod(d.date));
  const sum = (rows, key) => rows.reduce((a, r) => a + (Number(r[key]) || 0), 0);

  return {
    ok: true,
    meta: {
      generatedAt: new Date().toISOString(),
      plan: normalizePlan(input.plan),
      period: { from, to },
      sources: input.sources || ["jovatax_workspace"],
      limits: [
        "Rapport informatif — pas une déclaration fiscale officielle.",
        "Basé uniquement sur les données utilisateur fournies.",
        "Mémoire conversationnelle exclue du ledger.",
      ],
      counts: { invoices: inv.length, expenses: exp.length },
      totals: {
        invoiceTtc: sum(inv, "ttc"),
        invoiceHt: sum(inv, "ht"),
        expenseTtc: sum(exp, "ttc"),
      },
    },
    invoices: inv,
    expenses: exp,
    profileSnapshot: input.profile
      ? { displayHint: input.profile.display_name || input.profile.displayName || null }
      : null,
  };
}

/** @param {any[]} rows @param {string[]} columns */
function toCsv(rows, columns) {
  const esc = (v) => {
    const s = v == null ? "" : String(v);
    if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const header = columns.join(";");
  const body = rows.map((r) => columns.map((c) => esc(r[c])).join(";")).join("\n");
  return `\uFEFF${header}\n${body}\n`;
}

/**
 * @param {ReturnType<typeof buildReportDataset>} dataset
 */
export function generateExcelCsv(dataset) {
  if (!dataset?.ok) return { ok: false, reason: dataset?.reason || "NO_DATA" };
  const invRows = dataset.invoices.map((f) => ({
    type: "facture",
    id: f.id,
    date: f.date || f.issueDate || "",
    client: f.client || f.clientName || "",
    ht: f.ht ?? "",
    tva: f.tva ?? "",
    ttc: f.ttc ?? "",
    statut: f.statut || "",
  }));
  const expRows = dataset.expenses.map((d) => ({
    type: "depense",
    id: d.id,
    date: d.date || "",
    client: d.marchand || d.note || "",
    ht: d.ht ?? "",
    tva: d.tva ?? "",
    ttc: d.ttc ?? "",
    statut: d.categorie || d.category || "",
  }));
  const csv = toCsv([...invRows, ...expRows], ["type", "id", "date", "client", "ht", "tva", "ttc", "statut"]);
  const metaCsv = toCsv(
    [
      { k: "generatedAt", v: dataset.meta.generatedAt },
      { k: "period.from", v: dataset.meta.period.from },
      { k: "period.to", v: dataset.meta.period.to },
      { k: "sources", v: dataset.meta.sources.join("|") },
      { k: "disclaimer", v: dataset.meta.limits[0] },
    ],
    ["k", "v"]
  );
  return {
    ok: true,
    mime: "text/csv;charset=utf-8",
    filename: `jovatax-rapport-${dataset.meta.period.from || "all"}-${dataset.meta.period.to || "all"}.csv`,
    content: `${metaCsv}\n${csv}`,
    excelCompatible: true,
  };
}

/** Minimal PDF (texte) — sans dépendance externe. */
function escapePdf(str) {
  return String(str).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/**
 * @param {ReturnType<typeof buildReportDataset>} dataset
 */
export function generatePdfReport(dataset) {
  if (!dataset?.ok) return { ok: false, reason: dataset?.reason || "NO_DATA" };
  if (!catalogCanUse(dataset.meta.plan, "reports_excel_pdf") && normalizePlan(dataset.meta.plan) !== "standard_plus") {
    // Standard Plus: rapports basiques OK en CSV ; PDF complet Pro+
    if (!catalogCanUse(dataset.meta.plan, "reports_basic")) {
      return { ok: false, reason: "PLAN_REQUIRED" };
    }
  }

  const lines = [
    "Jovatax — Rapport periode",
    `Genere: ${dataset.meta.generatedAt}`,
    `Periode: ${dataset.meta.period.from || "?"} -> ${dataset.meta.period.to || "?"}`,
    `Sources: ${dataset.meta.sources.join(", ")}`,
    `Factures: ${dataset.meta.counts.invoices} | Depenses: ${dataset.meta.counts.expenses}`,
    `Total factures TTC: ${dataset.meta.totals.invoiceTtc}`,
    `Total depenses TTC: ${dataset.meta.totals.expenseTtc}`,
    "",
    "LIMITES:",
    ...dataset.meta.limits,
    "",
    "Ce document n'est PAS une declaration fiscale officielle.",
  ];

  const contentLines = lines
    .map((line, i) => `BT /F1 10 Tf 50 ${750 - i * 14} Td (${escapePdf(line)}) Tj ET`)
    .join("\n");

  const stream = contentLines;
  const objects = [];
  objects.push("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj");
  objects.push("2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj");
  objects.push(
    "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj"
  );
  objects.push(`4 0 obj<< /Length ${stream.length} >>stream\n${stream}\nendstream endobj`);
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
    filename: `jovatax-rapport-${dataset.meta.period.from || "all"}-${dataset.meta.period.to || "all"}.pdf`,
    content: pdf,
    encoding: "latin1_bytes_as_string",
  };
}

/**
 * @param {{ plan: string, period: { from: string, to: string }, factures?: any[], depenses?: any[], profile?: any }} input
 */
export function generateUserReports(input) {
  const dataset = buildReportDataset(input);
  if (!dataset.ok) return dataset;
  const excel = generateExcelCsv(dataset);
  const pdf = generatePdfReport(dataset);
  return {
    ok: true,
    meta: dataset.meta,
    excel,
    pdf,
    storageHint: "Stocker via jovatax_reports + Storage RLS (user_id) — jamais public sans auth.",
  };
}

/** Déclenche un téléchargement navigateur (UI). */
export function triggerDownload(filename, content, mime) {
  if (typeof document === "undefined") return { ok: false, reason: "NO_DOM" };
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return { ok: true };
}

/**
 * Métadonnées rapport en DB (pas de faux storage_path tant que bucket upload absent).
 * @param {{ userId?: string, plan: string, meta: any, format?: "csv"|"pdf"|"both" }} input
 */
export async function persistReportMetadata(input) {
  const sb = getSupabase();
  if (!sb || !input.userId) {
    return { ok: false, reason: "NO_SUPABASE_OR_USER", storage_path: null };
  }
  const format =
    input.format ||
    (catalogCanUse(input.plan, "reports_excel_pdf") ? "both" : "csv");
  const row = {
    user_id: input.userId,
    period_from: input.meta?.period?.from || null,
    period_to: input.meta?.period?.to || null,
    sources: input.meta?.sources || ["jovatax_workspace"],
    limits: input.meta?.limits || [],
    meta: {
      generatedAt: input.meta?.generatedAt,
      plan: input.meta?.plan,
      counts: input.meta?.counts,
      totals: input.meta?.totals,
    },
    storage_path: null,
    format,
  };
  const { data, error } = await sb.from("jovatax_reports").insert(row).select("id").maybeSingle();
  if (error) return { ok: false, reason: error.message, storage_path: null };
  return { ok: true, id: data?.id, storage_path: null };
}
