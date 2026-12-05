// @ts-check
/**
 * Capture photo / import fichier — chemins fiables Capacitor + WebView.
 * Pas de display:none + click silencieux ; feedback d’échec explicite.
 */
import { isNativeShell } from "./platform.js";

/** @typedef {'cancelled'|'permission_denied'|'no_file'|'native_failed'|'input_unavailable'|'unknown'} CaptureErrorCode */

export const CAPTURE_ERROR = Object.freeze({
  CANCELLED: /** @type {CaptureErrorCode} */ ("cancelled"),
  PERMISSION_DENIED: /** @type {CaptureErrorCode} */ ("permission_denied"),
  NO_FILE: /** @type {CaptureErrorCode} */ ("no_file"),
  NATIVE_FAILED: /** @type {CaptureErrorCode} */ ("native_failed"),
  INPUT_UNAVAILABLE: /** @type {CaptureErrorCode} */ ("input_unavailable"),
  UNKNOWN: /** @type {CaptureErrorCode} */ ("unknown"),
});

/**
 * @param {CaptureErrorCode} code
 * @param {string} [detail]
 */
export function captureError(code, detail) {
  const err = new Error(detail || code);
  err.name = "CaptureError";
  /** @type {any} */ (err).code = code;
  return err;
}

/**
 * Messages FR pour toast — jamais d’échec silencieux.
 * @param {unknown} err
 * @returns {string}
 */
export function describeCaptureError(err) {
  const code =
    err && typeof err === "object" && "code" in err
      ? /** @type {{ code?: string }} */ (err).code
      : null;
  const msg = err instanceof Error ? err.message : String(err || "");
  const lower = msg.toLowerCase();

  if (
    code === CAPTURE_ERROR.CANCELLED ||
    lower.includes("cancel") ||
    lower.includes("user denied") ||
    lower.includes("user cancelled")
  ) {
    return "Capture annulée — aucun fichier reçu.";
  }
  if (
    code === CAPTURE_ERROR.PERMISSION_DENIED ||
    lower.includes("permission") ||
    lower.includes("not authorized") ||
    lower.includes("denied")
  ) {
    return "Permission caméra refusée. Autorise Jovatax dans les réglages Android, puis réessaie.";
  }
  if (code === CAPTURE_ERROR.NO_FILE) {
    return "Aucun fichier sélectionné.";
  }
  if (code === CAPTURE_ERROR.INPUT_UNAVAILABLE) {
    return "Sélecteur de fichier indisponible. Réessaie ou redémarre l’app.";
  }
  if (code === CAPTURE_ERROR.NATIVE_FAILED) {
    return msg && msg !== CAPTURE_ERROR.NATIVE_FAILED
      ? msg
      : "Échec de la capture photo. Réessaie ou utilise Importer.";
  }
  if (msg && msg.length < 160) return msg;
  return "Impossible d’importer ce fichier. Réessaie.";
}

/**
 * Convertit webPath / dataUrl Capacitor en File.
 * @param {string} uri
 * @param {{ fileName?: string, mimeType?: string }} [opts]
 * @returns {Promise<File>}
 */
export async function uriToFile(uri, opts = {}) {
  const res = await fetch(uri);
  if (!res.ok) throw captureError(CAPTURE_ERROR.NATIVE_FAILED, "Lecture de la photo impossible.");
  const blob = await res.blob();
  const mime = opts.mimeType || blob.type || "image/jpeg";
  const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
  const fileName = opts.fileName || `scan-${Date.now()}.${ext}`;
  return new File([blob], fileName, { type: mime });
}

/**
 * Photo native via @capacitor/camera (Android/iOS). Sur Web → null (fallback input).
 * @returns {Promise<File|null>}
 */
export async function capturePhotoNative() {
  if (!isNativeShell()) return null;
  try {
    const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
    let perms = await Camera.checkPermissions();
    if (perms.camera !== "granted") {
      perms = await Camera.requestPermissions({ permissions: ["camera"] });
    }
    if (perms.camera !== "granted") {
      throw captureError(CAPTURE_ERROR.PERMISSION_DENIED);
    }

    const photo = await Camera.getPhoto({
      quality: 85,
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera,
      correctOrientation: true,
      saveToGallery: false,
    });

    const uri = photo.webPath || photo.path;
    if (!uri) throw captureError(CAPTURE_ERROR.NO_FILE);
    const mime = photo.format === "png" ? "image/png" : "image/jpeg";
    return uriToFile(uri, {
      fileName: `scan-${Date.now()}.${photo.format === "png" ? "png" : "jpg"}`,
      mimeType: mime,
    });
  } catch (err) {
    if (err && typeof err === "object" && "code" in err && /** @type {any} */ (err).name === "CaptureError") {
      throw err;
    }
    const msg = err instanceof Error ? err.message : String(err || "");
    const lower = msg.toLowerCase();
    if (lower.includes("cancel") || lower.includes("user denied") || lower.includes("no image")) {
      throw captureError(CAPTURE_ERROR.CANCELLED, msg);
    }
    if (lower.includes("permission") || lower.includes("not authorized") || lower.includes("denied")) {
      throw captureError(CAPTURE_ERROR.PERMISSION_DENIED, msg);
    }
    throw captureError(CAPTURE_ERROR.NATIVE_FAILED, msg || "Échec capture native");
  }
}

/**
 * Déclenche un input file sans display:none (opacity/clip).
 * @param {HTMLInputElement | null} input
 * @returns {void}
 */
export function triggerFileInput(input) {
  if (!input) throw captureError(CAPTURE_ERROR.INPUT_UNAVAILABLE);
  input.click();
}

/**
 * Lit le premier fichier d’un change event ; vide = erreur explicite.
 * @param {Event | { target?: HTMLInputElement | null }} e
 * @returns {File}
 */
export function fileFromInputEvent(e) {
  const input = /** @type {HTMLInputElement | null} */ (e?.target ?? null);
  const fichier = input?.files?.[0] ?? null;
  if (input) input.value = "";
  if (!fichier) throw captureError(CAPTURE_ERROR.NO_FILE);
  return fichier;
}

/** Style input « invisible mais cliquable » — évite display:none WebView. */
export const FILE_INPUT_SAFE_STYLE = Object.freeze({
  position: "fixed",
  left: "0",
  top: "0",
  width: "1px",
  height: "1px",
  opacity: "0",
  overflow: "hidden",
  zIndex: "-1",
});
