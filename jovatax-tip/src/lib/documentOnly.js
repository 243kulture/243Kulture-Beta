// @ts-check
/**
 * Documents-only — enregistrement sans dépense ni brouillon comptable.
 */
import { DOCUMENT_SOURCE } from "../ocr/sources.js";

/**
 * @param {{
 *   id: string,
 *   nom: string,
 *   annee?: string,
 *   date?: string,
 *   source?: string,
 *   storagePath?: string|null,
 *   fileName?: string|null,
 *   linkedExpenseId?: string|null,
 *   linkedChecklistId?: string|null,
 *   statut?: string,
 *   ocrConfidence?: number|null,
 *   dataset?: string,
 * }} input
 */
export function buildDocumentOnlyRecord(input) {
  const date = input.date || new Date().toISOString().slice(0, 10);
  return {
    id: String(input.id),
    nom: input.nom || "Document",
    annee: input.annee || date.slice(0, 4),
    date,
    source: input.source || DOCUMENT_SOURCE.MANUAL,
    storagePath: input.storagePath ?? null,
    fileName: input.fileName ?? null,
    linkedExpenseId: input.linkedExpenseId ?? null,
    linkedChecklistId: input.linkedChecklistId ?? null,
    statut: input.statut || "ajouté",
    ocrConfidence: input.ocrConfidence ?? null,
    dataset: input.dataset || "user",
    documentOnly: true,
  };
}

/**
 * True si le doc n’est lié à aucune dépense (keepable non-comptable).
 * @param {any} doc
 */
export function isDocumentOnlyKeepable(doc) {
  if (!doc) return false;
  if (doc.documentOnly === true) return true;
  return !doc.linkedExpenseId;
}

/**
 * Fusionne checklist template + docs persistés (statut / storage conservés).
 * @param {any[]} templateDocs
 * @param {any[]} persistedDocs
 */
export function mergeChecklistWithPersisted(templateDocs, persistedDocs) {
  const byId = new Map(
    (Array.isArray(persistedDocs) ? persistedDocs : [])
      .filter((d) => d && d.id != null)
      .map((d) => [String(d.id), d])
  );
  const merged = (Array.isArray(templateDocs) ? templateDocs : []).map((t) => {
    const p = byId.get(String(t.id));
    if (!p) {
      return {
        ...t,
        statut: t.statut || t.statutInit || "à fournir",
        storagePath: null,
        fileName: null,
        documentOnly: true,
      };
    }
    byId.delete(String(t.id));
    return {
      ...t,
      ...p,
      // métadonnées checklist product restent la source pour libellés
      nom: t.nom,
      aide: t.aide,
      obligatoire: t.obligatoire,
      conditional: t.conditional ?? p.conditional,
      statut: p.statut || t.statut || "à fournir",
      storagePath: p.storagePath ?? null,
      fileName: p.fileName ?? null,
      documentOnly: true,
    };
  });
  // Docs libres (Impôts / hors checklist) encore en base
  for (const extra of byId.values()) {
    if (extra?.archived) continue;
    merged.push({ ...extra, documentOnly: extra.documentOnly !== false && !extra.linkedExpenseId });
  }
  return merged;
}
