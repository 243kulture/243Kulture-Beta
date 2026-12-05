// @ts-check
import { getSupabase } from "../lib/supabase.js";

export const BUCKET = "jovatax-files";

/** Chemin objet : {userId}/{kind}/{entityId}/{filename} */
export function buildObjectPath(userId, kind, entityId, filename) {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `${userId}/${kind}/${entityId}/${safe}`;
}

/**
 * Upload a justificatif / document original into the private user-prefixed bucket.
 * @param {string} userId
 * @param {"expenses"|"invoices"|"documents"} kind
 * @param {string} entityId
 * @param {File|Blob} file
 * @param {{ fileName?: string, contentType?: string }} [opts]
 */
export async function uploadUserFile(userId, kind, entityId, file, opts = {}) {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase non configuré");
  const fileName =
    opts.fileName ||
    (typeof File !== "undefined" && file instanceof File ? file.name : null) ||
    `${entityId}.bin`;
  const contentType =
    opts.contentType ||
    (typeof file.type === "string" && file.type) ||
    "application/octet-stream";
  const path = buildObjectPath(userId, kind, entityId, fileName);
  const { error } = await sb.storage.from(BUCKET).upload(path, file, { upsert: true, contentType });
  if (error) throw error;
  // Bucket is private — public URL is not readable without auth; prefer signed URL for display.
  const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(path);
  let signedUrl = null;
  const signed = await sb.storage.from(BUCKET).createSignedUrl(path, 60 * 60);
  if (!signed.error) signedUrl = signed.data?.signedUrl || null;
  return { path, publicUrl: pub.publicUrl, signedUrl };
}

/**
 * @param {string} userId
 * @param {string} expenseId
 * @param {File} file
 */
export async function uploadExpenseJustificatif(userId, expenseId, file) {
  return uploadUserFile(userId, "expenses", expenseId, file);
}

/**
 * @param {string} userId
 * @param {string} documentId
 * @param {File|Blob} file
 * @param {{ fileName?: string }} [opts]
 */
export async function uploadDocumentOriginal(userId, documentId, file, opts = {}) {
  return uploadUserFile(userId, "documents", documentId, file, opts);
}

/** @param {string} userId */
export async function listUserFiles(userId) {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb.storage.from(BUCKET).list(userId, { limit: 100 });
  if (error) throw error;
  return data || [];
}

/** @param {string} userId */
export async function removeAllUserFiles(userId) {
  const sb = getSupabase();
  if (!sb) return;
  const walk = async (prefix) => {
    const { data, error } = await sb.storage.from(BUCKET).list(prefix, { limit: 200 });
    if (error || !data?.length) return;
    const files = data.filter((o) => o.id).map((o) => `${prefix}/${o.name}`);
    const folders = data.filter((o) => !o.id);
    if (files.length) await sb.storage.from(BUCKET).remove(files);
    for (const f of folders) await walk(`${prefix}/${f.name}`);
  };
  await walk(userId);
}
