// @ts-check
import { describe, expect, it } from "vitest";
import {
  emptyBien,
  emptyLocataire,
  normalizeBiens,
  summarizeRealEstate,
  missingFieldsForBien,
  chargesByCategory,
  biensFromPreferences,
} from "./realEstate.js";

describe("realEstate blank slate", () => {
  it("ne seed aucun bien par défaut", () => {
    expect(normalizeBiens(undefined)).toEqual([]);
    expect(biensFromPreferences({})).toEqual([]);
    expect(biensFromPreferences(null)).toEqual([]);
  });

  it("marque les champs manquants", () => {
    const b = emptyBien();
    const missing = missingFieldsForBien(b);
    expect(missing.some((m) => m.field === "nom")).toBe(true);
    expect(missing.some((m) => m.field === "loyer")).toBe(true);
  });

  it("agrège loyers / retards / charges par catégorie", () => {
    const bien = emptyBien({
      nom: "Studio",
      adresse: "Bruxelles",
      locataires: [
        emptyLocataire({ nom: "A", loyerMensuel: 700, statutLoyer: "encaisse" }),
        emptyLocataire({ nom: "B", loyerMensuel: 200, statutLoyer: "en_retard" }),
      ],
      loyerAttenduMensuel: 900,
      charges: [
        { id: "1", categorie: "assurance", montant: 40, estime: false },
        { id: "2", categorie: "copropriete", montant: 80, estime: true },
      ],
      credit: { montantRestant: 100000, mensualite: 500, taux: 2.5, echeance: "2035" },
      precompte: { montant: 600, echeance: "2026-09-30", statut: "à venir" },
    });
    const byCat = chargesByCategory(bien);
    expect(byCat.assurance.total).toBe(40);
    expect(byCat.copropriete.estime).toBe(true);
    const s = summarizeRealEstate([bien]);
    expect(s.biensCount).toBe(1);
    expect(s.locatairesCount).toBe(2);
    expect(s.loyerAttendu).toBe(900);
    expect(s.loyerEncaisse).toBe(700);
    expect(s.loyerRetard).toBe(200);
    expect(s.chargesMensuelles).toBe(120);
    expect(s.creditMensuel).toBe(500);
    expect(s.confidence).toBe("ESTIMATE");
  });
});
