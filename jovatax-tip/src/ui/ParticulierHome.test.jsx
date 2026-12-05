// @ts-check
import { describe, expect, it, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ParticulierHome } from "./ParticulierHome.jsx";

const C = {
  ink: "#1F2937",
  muted: "#64748B",
  brand: "#123B32",
  surface: "#fff",
  line: "#e2e8f0",
  alert: "#B42318",
  link: "#2F6A87",
  paper: "#f6f4ef",
};

describe("ParticulierHome", () => {
  it("1er écran : résumé, manquants, prochaine action, docs, assistant — pas de dump avancé", () => {
    const html = renderToStaticMarkup(
      <ParticulierHome
        prenom="Sam"
        profilLabel="salarié"
        situationHonesty="Estimation indicative — pas une déclaration définitive."
        missingItems={[
          { id: "doc-1", title: "Fiche 281.10", detail: "Employeur", urgent: true },
        ]}
        nextAction={{
          id: "doc-1",
          title: "Fournir : Fiche 281.10",
          detail: "Pièce pour ta déclaration",
          onClick: vi.fn(),
          urgent: true,
        }}
        docsReady={0}
        docsTotal={2}
        immoSummary={{ biensCount: 0, loyerAttendu: null, loyerRetard: 0, confidence: "MISSING_INFORMATION" }}
        onOpenFinances={vi.fn()}
        onOpenImmo={vi.fn()}
        onOpenImpots={vi.fn()}
        onOpenAi={vi.fn()}
        C={C}
        formatMoney={(n) => (n == null ? "Info manquante" : `${n} €`)}
      />
    );
    expect(html).toContain('data-testid="particulier-home"');
    expect(html).toContain('data-testid="next-action-cta"');
    expect(html).toContain('data-testid="access-docs"');
    expect(html).toContain('data-testid="access-assistant"');
    expect(html).toContain('data-testid="missing-highlights"');
    expect(html).toContain("Fiche 281.10");
    expect(html).toContain("Estimation indicative");
    // Avancé replié par défaut
    expect(html).not.toContain('data-testid="advanced-panes"');
    expect(html).not.toContain("0 €");
  });

  it("empty state sans manquants ni action", () => {
    const html = renderToStaticMarkup(
      <ParticulierHome
        prenom="Sam"
        profilLabel="particulier"
        missingItems={[]}
        nextAction={null}
        onOpenFinances={vi.fn()}
        onOpenImmo={vi.fn()}
        onOpenImpots={vi.fn()}
        onOpenAi={vi.fn()}
        C={C}
      />
    );
    expect(html).toContain("Rien d");
  });
});
