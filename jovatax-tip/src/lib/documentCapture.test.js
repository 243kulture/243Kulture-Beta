import { describe, expect, it } from "vitest";
import {
  CAPTURE_ERROR,
  captureError,
  describeCaptureError,
  fileFromInputEvent,
} from "./documentCapture.js";

describe("documentCapture feedback", () => {
  it("toast FR pour annulation", () => {
    expect(describeCaptureError(captureError(CAPTURE_ERROR.CANCELLED))).toMatch(/annul/i);
  });

  it("toast FR pour permission refusée", () => {
    expect(describeCaptureError(captureError(CAPTURE_ERROR.PERMISSION_DENIED))).toMatch(/Permission/i);
  });

  it("toast FR pour aucun fichier", () => {
    expect(describeCaptureError(captureError(CAPTURE_ERROR.NO_FILE))).toMatch(/Aucun fichier/i);
  });

  it("fileFromInputEvent refuse files vide (pas de silence)", () => {
    expect(() =>
      fileFromInputEvent({ target: { files: [], value: "" } })
    ).toThrow(/no_file|Aucun/i);
    try {
      fileFromInputEvent({ target: { files: [], value: "x" } });
    } catch (e) {
      expect(/** @type {any} */ (e).code).toBe(CAPTURE_ERROR.NO_FILE);
      expect(describeCaptureError(e)).toMatch(/Aucun fichier/i);
    }
  });

  it("fileFromInputEvent retourne le File", () => {
    const f = new File(["x"], "a.pdf", { type: "application/pdf" });
    const got = fileFromInputEvent({ target: { files: [f], value: "a.pdf" } });
    expect(got.name).toBe("a.pdf");
  });
});
