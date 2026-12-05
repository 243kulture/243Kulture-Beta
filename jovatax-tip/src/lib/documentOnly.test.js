import { describe, expect, it } from "vitest";
import { buildDocumentOnlyRecord, isDocumentOnlyKeepable, mergeChecklistWithPersisted } from "./documentOnly.js";
import { buildObjectPath } from "../data/storage.js";
import { DOCUMENT_SOURCE } from "../ocr/sources.js";

describe("documentOnly", () => {
  it("enregistre un doc sans linkedExpenseId ni draft", () => {
    const doc = buildDocumentOnlyRecord({
      id: "X-99",
      nom: "Attestation",
      storagePath: "user-a/documents/X-99/att.pdf",
      fileName: "att.pdf",
      source: DOCUMENT_SOURCE.MANUAL,
    });
    expect(doc.documentOnly).toBe(true);
    expect(doc.linkedExpenseId).toBeNull();
    expect(doc).not.toHaveProperty("draftJournal");
    expect(isDocumentOnlyKeepable(doc)).toBe(true);
  });

  it("path storage isolé par user", () => {
    const path = buildObjectPath("user-a", "documents", "X-1", "fiche.pdf");
    expect(path.startsWith("user-a/")).toBe(true);
    expect(path).not.toContain("user-b");
  });

  it("merge checklist conserve statut/storage persistés", () => {
    const template = [
      { id: "ouv-1", nom: "Fiche 281.10", obligatoire: true, statutInit: "à fournir" },
      { id: "ouv-2", nom: "Autre", obligatoire: false, statutInit: "à fournir" },
    ];
    const persisted = [
      {
        id: "ouv-1",
        statut: "ajouté",
        storagePath: "u1/documents/ouv-1/f.pdf",
        fileName: "f.pdf",
        nom: "ancien nom",
      },
      { id: "extra-1", nom: "Doc libre", statut: "ajouté", storagePath: "u1/documents/extra-1/x.pdf" },
    ];
    const merged = mergeChecklistWithPersisted(template, persisted);
    const ouv1 = merged.find((d) => d.id === "ouv-1");
    expect(ouv1?.statut).toBe("ajouté");
    expect(ouv1?.storagePath).toContain("u1/");
    expect(ouv1?.nom).toBe("Fiche 281.10");
    expect(merged.some((d) => d.id === "extra-1")).toBe(true);
    expect(merged.find((d) => d.id === "ouv-2")?.statut).toBe("à fournir");
  });
});
