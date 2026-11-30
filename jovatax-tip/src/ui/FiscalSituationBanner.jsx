import React from "react";

/* Aligné tokens identité (success / missing / estimate) */
const COV = {
  REAL: { bg: "#E8F8EE", color: "#16A34A", label: "Couverture complète" },
  PARTIAL: { bg: "#FFF7E6", color: "#92610A", label: "Couverture partielle" },
  A_VENIR: { bg: "#EEF2F6", color: "#334155", label: "disponible prochainement" },
}

/** Libellé produit pour couverture A_VENIR (coming soon). */
export const A_VENIR_LABEL = "disponible prochainement";

/**
 * @param {{
 *   state: {
 *     primaryLabel: string,
 *     coverage: string,
 *     secondaryLabels?: string[],
 *     taxYear: number,
 *     onemGuidance?: any[],
 *     legalStructure?: string|null,
 *     independentRegime?: string|null,
 *   },
 *   structureLabel?: string|null,
 *   bannerNote?: string|null,
 * }} props
 */
export function FiscalSituationBanner({ state, structureLabel = null, bannerNote = null }) {
  if (!state) return null;
  const cov = COV[state.coverage] || COV.PARTIAL;
  const struct =
    structureLabel ||
    (state.legalStructure === "societe"
      ? "Société"
      : state.legalStructure === "asbl"
        ? "ASBL (entité)"
        : state.legalStructure === "pp"
          ? "Personne physique"
          : null);
  const regimeNote =
    state.independentRegime === "complementaire"
      ? "Régime : activité complémentaire."
      : state.independentRegime === "principal"
        ? "Régime : activité principale."
        : null;
  return (
    <div className="rounded-2xl px-1 py-3 mb-5 text-xs leading-relaxed" style={{ background: "transparent", color: cov.color, borderBottom: `1px solid ${cov.bg}` }}>
      <div className="font-medium mb-1">
        Profil fiscal {state.taxYear} — {state.primaryLabel}
        {struct ? <span className="opacity-90"> · {struct}</span> : null}
        <span className="ml-2 opacity-80">({cov.label})</span>
      </div>
      {regimeNote && <p className="opacity-90">{regimeNote}</p>}
      {bannerNote && <p className="opacity-90">{bannerNote}</p>}
      {state.secondaryLabels?.length > 0 && (
        <p className="opacity-90">
          Situations complémentaires : {state.secondaryLabels.join(" · ")}. Les chiffres principaux reflètent la situation
          primaire ; le cumul mixte reste indicatif.
        </p>
      )}
      {!struct && (
        <p className="opacity-80 mt-1">
          Jovatax couvre aussi les situations mixtes (salarié + indépendant, location, etc.) — ce n’est pas réservé aux
          indépendants.
        </p>
      )}
      {state.onemGuidance?.length > 0 && (
        <p className="mt-2 opacity-90">
          <strong>Social (ONEM)</strong> — hors calcul fiscal : {state.onemGuidance[0]?.title}.
        </p>
      )}
    </div>
  );
}
