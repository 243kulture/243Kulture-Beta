/**
 * Generates a realistic Belgian sample invoice PDF (text layer) for OCR tests.
 * Output: src/ocr/fixtures/sample-invoice-be.pdf
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "../src/ocr/fixtures");
mkdirSync(outDir, { recursive: true });

const lines = [
  "BT",
  "/F1 16 Tf",
  "50 800 Td",
  "(BUREAUPLUS SPRL) Tj",
  "0 -22 Td",
  "/F1 11 Tf",
  "(Rue de la Loi 16, 1000 Bruxelles) Tj",
  "0 -16 Td",
  "(BE0123.456.789) Tj",
  "0 -28 Td",
  "/F1 14 Tf",
  "(FACTURE FAC-2026-0847) Tj",
  "0 -22 Td",
  "/F1 11 Tf",
  "(Date facture : 15/03/2026) Tj",
  "0 -16 Td",
  "(Echeance : 14/04/2026) Tj",
  "0 -16 Td",
  "(Client : Demo Independant BE) Tj",
  "0 -28 Td",
  "(Objet : Abonnement logiciel comptable) Tj",
  "0 -22 Td",
  "(Ligne 1  Abonnement Pro mensuel          100.00 EUR) Tj",
  "0 -18 Td",
  "(Total HTVA                               100.00 EUR) Tj",
  "0 -18 Td",
  "(TVA 21 %                                  21.00 EUR) Tj",
  "0 -18 Td",
  "/F1 12 Tf",
  "(Total TTC                                121.00 EUR) Tj",
  "0 -24 Td",
  "/F1 10 Tf",
  "(IBAN BE68 5390 0754 7034  - Merci pour votre confiance.) Tj",
  "ET",
];

const stream = lines.join("\n") + "\n";
const objects = [];
objects.push("1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n");
objects.push("2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n");
objects.push(
  "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n"
);
objects.push(`4 0 obj<< /Length ${stream.length} >>stream\n${stream}endstream\nendobj\n`);
objects.push("5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n");

let pdf = "%PDF-1.4\n";
const offsets = [0];
for (const obj of objects) {
  offsets.push(Buffer.byteLength(pdf, "utf8"));
  pdf += obj;
}
const xrefPos = Buffer.byteLength(pdf, "utf8");
pdf += `xref\n0 ${objects.length + 1}\n`;
pdf += "0000000000 65535 f \n";
for (let i = 1; i <= objects.length; i++) {
  pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
}
pdf += `trailer<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

const outPath = join(outDir, "sample-invoice-be.pdf");
writeFileSync(outPath, pdf);
console.log("Wrote", outPath, `(${Buffer.byteLength(pdf)} bytes)`);

// Also write the expected plain-text twin for parser unit tests (same content, not used by production OCR).
writeFileSync(
  join(outDir, "sample-invoice-be.txt"),
  [
    "BUREAUPLUS SPRL",
    "Rue de la Loi 16, 1000 Bruxelles",
    "BE0123.456.789",
    "FACTURE FAC-2026-0847",
    "Date facture : 15/03/2026",
    "Echeance : 14/04/2026",
    "Client : Demo Independant BE",
    "Objet : Abonnement logiciel comptable",
    "Ligne 1  Abonnement Pro mensuel          100.00 EUR",
    "Total HTVA                               100.00 EUR",
    "TVA 21 %                                  21.00 EUR",
    "Total TTC                                121.00 EUR",
    "IBAN BE68 5390 0754 7034  - Merci pour votre confiance.",
  ].join("\n")
);
