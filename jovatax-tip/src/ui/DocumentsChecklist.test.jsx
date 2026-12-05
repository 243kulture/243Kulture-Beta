// @ts-check
import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DocumentsChecklist } from "./DocumentsChecklist.jsx";

const C = {
  ink: "#1F2937",
  muted: "#64748B",
  brand: "#123B32",
  surface: "#fff",
  line: "#e2e8f0",
  paper: "#f6f4ef",
};

function Carte({ children, className = "", ...rest }) {
  return (
    <div className={className} {...rest}>
      {children}
    </div>
  );
}

function Pastille({ statut }) {
  return <span data-statut={statut}>{statut}</span>;
}

describe("DocumentsChecklist", () => {
  it("affiche besoin + statut réel, pas de faux validé", () => {
    const html = renderToStaticMarkup(
      <DocumentsChecklist
        docs={[
          {
            id: "ouv-1",
            nom: "Fiche 281.10",
            aide: "Envoyée par l'employeur",
            obligatoire: true,
            statut: "à fournir",
          },
          {
            id: "ouv-enfant",
            nom: "Frais de garde",
            aide: "Si enfant à charge",
            conditional: true,
            statut: "ajouté",
          },
        ]}
        onMark={vi.fn()}
        C={C}
        Carte={Carte}
        Pastille={Pastille}
        summary={{ ready: 0, total: 1, tousPrets: false }}
      />
    );
    expect(html).toContain('data-testid="documents-checklist"');
    expect(html).toContain("Obligatoire");
    expect(html).toContain("Conditionnel");
    expect(html).toMatch(/Envoyée par l(&#x27;|')employeur/);
    expect(html).toContain('data-statut="ajouté"');
    expect(html).toContain("Ajouter photo ou PDF");
    expect(html).toMatch(/Validé/);
  });
});
