// @ts-check
import React from "react";
import { Camera } from "lucide-react";
import { docNeedLabel, docNeedLevel, docStatutLabel, normalizeDocStatut } from "./particulierJourney.js";

/**
 * Checklist documents — nom, pourquoi, besoin, statut réel, action.
 * Pas de faux « Validé » : l’utilisateur marque Ajouté / À vérifier seulement.
 *
 * @param {{
 *   docs: { id: string, nom: string, aide?: string, obligatoire?: boolean, conditional?: boolean, need?: string, statut?: string }[],
 *   onMark: (doc: any) => void,
 *   C: Record<string, string>,
 *   Carte: React.ComponentType<any>,
 *   Pastille: React.ComponentType<{ statut: string }>,
 *   summary?: { ready: number, total: number, tousPrets: boolean },
 * }} props
 */
export function DocumentsChecklist({ docs, onMark, C, Carte, Pastille, summary }) {
  return (
    <div data-testid="documents-checklist">
      {summary && (
        <Carte className="p-4 mb-5">
          <div className="font-medium text-sm" style={{ color: C.ink }}>
            {summary.ready} / {summary.total} documents obligatoires prêts
          </div>
          <div className="text-xs mt-0.5" style={{ color: C.muted }}>
            {summary.tousPrets
              ? "Les pièces obligatoires sont marquées — ton comptable peut vérifier."
              : "Encore des pièces à fournir. « Validé » n’apparaît qu’après contrôle réel."}
          </div>
        </Carte>
      )}

      <div className="space-y-2 mb-6">
        {docs.map((d) => {
          const need = docNeedLevel(d);
          const statut = normalizeDocStatut(d.statut || "à fournir");
          const canSelfValidate = statut !== "validé";
          return (
            <Carte key={d.id} className="p-4" data-testid={`doc-row-${d.id}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="font-medium text-sm" style={{ color: C.ink }}>
                      {d.nom}
                    </div>
                    <span
                      className="text-xs shrink-0 px-1.5 py-0.5 rounded"
                      style={{ background: C.paper, color: C.muted }}
                      data-testid={`doc-need-${d.id}`}
                    >
                      {docNeedLabel(need)}
                    </span>
                  </div>
                  <div className="text-xs mt-1 leading-relaxed" style={{ color: C.muted }}>
                    {d.aide || "Pièce utile pour ta déclaration."}
                  </div>
                </div>
                <div className="shrink-0" data-testid={`doc-status-${d.id}`}>
                  <Pastille statut={statut} />
                </div>
              </div>
              {canSelfValidate && (
                <button
                  type="button"
                  onClick={() => onMark(d)}
                  className="nt-action mt-3 w-full rounded-xl py-2.5 text-sm font-medium flex items-center justify-center gap-2 min-h-[48px]"
                  style={{ background: C.paper, color: C.ink }}
                  data-testid={`doc-action-${d.id}`}
                >
                  <Camera size={15} />
                  {statut === "à fournir" ? "Ajouter photo ou PDF" : "Mettre à jour / remplacer"}
                </button>
              )}
              {statut === "validé" && (
                <p className="text-xs mt-2" style={{ color: C.muted }}>
                  Validé — {docStatutLabel(statut)}. Pas de modification locale.
                </p>
              )}
            </Carte>
          );
        })}
      </div>
    </div>
  );
}
