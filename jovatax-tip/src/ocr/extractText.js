// @ts-check

/**
 * Real text extraction from PDF (pdf.js) and images (Tesseract.js).
 * Never returns hardcoded invoice fields — only raw text from the file bytes.
 */

/**
 * @param {ArrayBuffer|Uint8Array|Blob|File} input
 * @param {{ mimeType?: string, fileName?: string }} [meta]
 * @returns {Promise<{ text: string, method: "pdfjs"|"tesseract"|"empty", pageCount?: number, mimeType: string, warnings: string[] }>}
 */
export async function extractTextFromFile(input, meta = {}) {
  const { bytes, mimeType, fileName } = await normalizeInput(input, meta);
  const warnings = [];
  const kind = classify(mimeType, fileName);

  if (kind === "pdf") {
    const text = await extractPdfText(bytes);
    if (!text.trim()) {
      warnings.push("PDF sans couche texte détectée — tentez une photo/scan (OCR image).");
    }
    return { text, method: "pdfjs", mimeType, warnings };
  }

  if (kind === "image") {
    const text = await extractImageText(bytes, mimeType);
    if (!text.trim()) warnings.push("OCR image : aucun texte lisible.");
    return { text, method: "tesseract", mimeType, warnings };
  }

  return {
    text: "",
    method: "empty",
    mimeType,
    warnings: [`Type non supporté pour OCR local (${mimeType || fileName || "inconnu"}). Utilisez PDF ou image JPEG/PNG/WebP.`],
  };
}

/**
 * @param {ArrayBuffer|Uint8Array|Blob|File} input
 * @param {{ mimeType?: string, fileName?: string }} meta
 */
async function normalizeInput(input, meta) {
  if (typeof File !== "undefined" && input instanceof File) {
    return {
      bytes: new Uint8Array(await input.arrayBuffer()),
      mimeType: meta.mimeType || input.type || "",
      fileName: meta.fileName || input.name || "",
    };
  }
  if (typeof Blob !== "undefined" && input instanceof Blob) {
    return {
      bytes: new Uint8Array(await input.arrayBuffer()),
      mimeType: meta.mimeType || input.type || "",
      fileName: meta.fileName || "",
    };
  }
  if (input instanceof ArrayBuffer) {
    return { bytes: new Uint8Array(input), mimeType: meta.mimeType || "", fileName: meta.fileName || "" };
  }
  // Node Buffer is a Uint8Array subclass — pdf.js rejects Buffer; copy to a plain Uint8Array.
  if (typeof Buffer !== "undefined" && Buffer.isBuffer?.(input)) {
    return {
      bytes: Uint8Array.from(input),
      mimeType: meta.mimeType || "",
      fileName: meta.fileName || "",
    };
  }
  if (input instanceof Uint8Array) {
    return {
      bytes: input.buffer.byteLength === input.byteLength ? input : Uint8Array.from(input),
      mimeType: meta.mimeType || "",
      fileName: meta.fileName || "",
    };
  }
  return {
    bytes: new Uint8Array(/** @type {any} */ (input)),
    mimeType: meta.mimeType || "",
    fileName: meta.fileName || "",
  };
}

/**
 * @param {string} mimeType
 * @param {string} fileName
 */
function classify(mimeType, fileName) {
  const mt = (mimeType || "").toLowerCase();
  const name = (fileName || "").toLowerCase();
  if (mt === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (mt.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp)$/.test(name)) return "image";
  // magic bytes
  return null;
}

/** @param {Uint8Array} bytes */
async function extractPdfText(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
    try {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/legacy/build/pdf.worker.mjs",
        import.meta.url
      ).toString();
    } catch {
      // Node/vitest: worker optional for getTextContent
    }
  }
  const data = bytes instanceof Uint8Array && !(typeof Buffer !== "undefined" && Buffer.isBuffer?.(bytes))
    ? bytes
    : Uint8Array.from(bytes);
  const loadingTask = pdfjs.getDocument({ data, useSystemFonts: true, disableWorker: true });
  const doc = await loadingTask.promise;
  const parts = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    parts.push(itemsToText(content.items));
  }
  if (typeof doc.destroy === "function") await doc.destroy();
  else if (typeof doc.cleanup === "function") doc.cleanup();
  return parts.join("\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** @param {any[]} items */
function itemsToText(items) {
  let lastY = null;
  let line = "";
  const lines = [];
  for (const it of items) {
    if (!("str" in it)) continue;
    const y = Array.isArray(it.transform) ? Math.round(it.transform[5]) : null;
    if (lastY != null && y != null && Math.abs(lastY - y) > 4) {
      if (line.trim()) lines.push(line.trim());
      line = it.str;
    } else {
      line = line ? `${line} ${it.str}` : it.str;
    }
    if (y != null) lastY = y;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.join("\n");
}

/**
 * @param {Uint8Array} bytes
 * @param {string} mimeType
 */
async function extractImageText(bytes, mimeType) {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("fra+eng", 1, {
    // keep defaults; tesseract.js resolves CDN/wasm itself
    logger: () => {},
  });
  try {
    const blobType = mimeType && mimeType.startsWith("image/") ? mimeType : "image/png";
    const blob = new Blob([bytes], { type: blobType });
    const {
      data: { text },
    } = await worker.recognize(blob);
    return String(text || "").trim();
  } finally {
    await worker.terminate();
  }
}
