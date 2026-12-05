// @ts-check
import React, { useState } from "react";
import { Building2, Calculator, ChevronDown, FileText, MessageCircle } from "lucide-react";

/**
 * Accueil particulier simplifié — 1er écran :
 * résumé situation, manquants importants, prochaine action, docs, assistant.
 * Détails avancés (impôts / immo) repliés.
 *
 * @param {{
 *   prenom: string,
 *   profilLabel: string,
 *   situationHonesty?: string,
 *   missingItems?: { id: string, title: string, detail?: string, urgent?: boolean }[],
 *   nextAction?: { id: string, title: string, detail?: string, urgent?: boolean, onClick?: () => void } | null,
 *   docsReady?: number,
 *   docsTotal?: number,
 *   showImmoShortcut?: boolean,
 *   immoSummary?: { biensCount: number, loyerAttendu: number|null, loyerRetard: number, confidence: string } | null,
 *   onOpenFinances: () => void,
 *   onOpenImmo: () => void,
 *   onOpenImpots: () => void,
 *   onOpenAi: () => void,
 *   C: Record<string, string>,
 *   formatMoney?: (n: number|null|undefined) => string,
 *   FiscalBanner?: React.ReactNode,
 * }} props
 */
export function ParticulierHome({
  prenom,
  profilLabel,
  situationHonesty = "Estimation indicative — pas une déclaration définitive.",
  missingItems = [],
  nextAction = null,
  docsReady = 0,
  docsTotal = 0,
  showImmoShortcut = false,
  immoSummary = null,
  onOpenFinances,
  onOpenImmo,
  onOpenImpots,
  onOpenAi,
  C,
  formatMoney = (n) => (n == null ? "Info manquante" : `${n} €`),
  FiscalBanner = null,
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const immoHint =
    !immoSummary || immoSummary.biensCount === 0
      ? "Aucun bien enregistré"
      : immoSummary.loyerRetard > 0
        ? `${formatMoney(immoSummary.loyerRetard)} de loyer en retard`
        : `${immoSummary.biensCount} bien${immoSummary.biensCount > 1 ? "s" : ""} · ${formatMoney(immoSummary.loyerAttendu)}/mois`;

  return (
    <div data-testid="particulier-home">
      <div className="mb-1 text-sm" style={{ color: C.muted }} data-testid="situation-label">
        {profilLabel}
      </div>
      <h1 className="nt-display text-[1.65rem] md:text-3xl leading-tight mb-2" style={{ color: C.ink }}>
        Salut {prenom}
      </h1>
      <p className="text-sm mb-4 max-w-md leading-relaxed" style={{ color: C.muted }} data-testid="situation-honesty">
        {situationHonesty}
      </p>

      {FiscalBanner}

      {/* Prochaine action recommandée */}
      {nextAction && (
        <section className="mb-6" aria-label="Prochaine action" data-testid="next-action">
          <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
            Prochaine étape
          </div>
          <button
            type="button"
            onClick={nextAction.onClick}
            className="nt-action w-full text-left rounded-2xl p-4 min-h-[52px]"
            style={{
              background: C.brand,
              color: "#fff",
              border: `1px solid ${C.brand}`,
            }}
            data-testid="next-action-cta"
          >
            <strong className="block text-base">{nextAction.title}</strong>
            {nextAction.detail ? (
              <span className="block text-sm mt-1" style={{ color: "rgba(255,255,255,.82)" }}>
                {nextAction.detail}
              </span>
            ) : null}
          </button>
        </section>
      )}

      {/* Manquants importants */}
      {missingItems.length > 0 && (
        <section className="mb-6" aria-label="Informations manquantes" data-testid="missing-highlights">
          <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
            Important — à compléter
          </div>
          <ul className="space-y-2">
            {missingItems.slice(0, 4).map((m) => (
              <li
                key={m.id}
                className="text-sm leading-snug"
                style={{ color: m.urgent ? C.alert : C.ink }}
                data-testid={`missing-${m.id}`}
              >
                <strong>{m.title}</strong>
                {m.detail ? <span style={{ color: C.muted }}> — {m.detail}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {missingItems.length === 0 && !nextAction && (
        <p className="text-sm mb-6" style={{ color: C.muted }} data-testid="particulier-empty-actions">
          Rien d&apos;urgent. Complète tes documents ou pose une question à l&apos;assistant.
        </p>
      )}

      {/* Accès rapides : docs + assistant (obligatoires sur 1er écran) */}
      <section className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3" aria-label="Accès essentiels">
        <button
          type="button"
          onClick={onOpenFinances}
          data-testid="access-docs"
          className="nt-action text-left rounded-2xl p-4 min-h-[5.5rem] flex flex-col justify-between"
          style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
        >
          <FileText size={20} style={{ color: C.brand }} aria-hidden="true" />
          <div>
            <div className="font-medium text-base">Documents</div>
            <div className="text-xs mt-0.5" style={{ color: C.muted }}>
              {docsTotal
                ? `${docsReady}/${docsTotal} obligatoires prêts`
                : "Pièces pour ta déclaration"}
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onOpenAi}
          data-testid="access-assistant"
          className="nt-action text-left rounded-2xl p-4 min-h-[5.5rem] flex flex-col justify-between"
          style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
        >
          <MessageCircle size={20} style={{ color: C.brand }} aria-hidden="true" />
          <div>
            <div className="font-medium text-base">Assistant Jovatax</div>
            <div className="text-xs mt-0.5" style={{ color: C.muted }}>
              Langage simple — s&apos;appuie sur ta mémoire, sans inventer de résultat fiscal
            </div>
          </div>
        </button>
      </section>

      {/* Avancé replié */}
      <section aria-label="Détails avancés">
        <button
          type="button"
          onClick={() => setAdvancedOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-2 text-sm min-h-11 py-2"
          style={{ color: C.muted }}
          data-testid="toggle-advanced"
          aria-expanded={advancedOpen}
        >
          <span>Impôts, immobilier et détails</span>
          <ChevronDown
            size={16}
            style={{
              transform: advancedOpen ? "rotate(180deg)" : "none",
              transition: "none",
            }}
          />
        </button>
        {advancedOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2" data-testid="advanced-panes">
            <button
              type="button"
              onClick={onOpenImpots}
              data-testid="pillar-impots"
              className="nt-action text-left rounded-2xl p-4 min-h-[6rem] flex flex-col justify-between"
              style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
            >
              <Calculator size={18} style={{ color: C.brand }} aria-hidden="true" />
              <div>
                <div className="font-medium">Impôts</div>
                <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                  Estimation IPP — manquant ≠ 0 €
                </div>
              </div>
            </button>
            {(showImmoShortcut || (immoSummary && immoSummary.biensCount > 0)) && (
              <button
                type="button"
                onClick={onOpenImmo}
                data-testid="pillar-immo"
                className="nt-action text-left rounded-2xl p-4 min-h-[6rem] flex flex-col justify-between"
                style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
              >
                <Building2
                  size={18}
                  style={{ color: immoSummary?.loyerRetard > 0 ? C.alert : C.brand }}
                  aria-hidden="true"
                />
                <div>
                  <div className="font-medium">Immobilier</div>
                  <div
                    className="text-xs mt-0.5"
                    style={{ color: immoSummary?.loyerRetard > 0 ? C.alert : C.muted }}
                  >
                    {immoHint}
                  </div>
                </div>
              </button>
            )}
            {/* Compat tests / accès finances via pilier */}
            <button
              type="button"
              onClick={onOpenFinances}
              data-testid="pillar-finances"
              className="nt-action text-left rounded-2xl p-4 min-h-[6rem] flex flex-col justify-between sm:col-span-2"
              style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
            >
              <FileText size={18} style={{ color: C.brand }} aria-hidden="true" />
              <div>
                <div className="font-medium">Finances perso</div>
                <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                  Documents et situation personnelle
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={onOpenAi}
              data-testid="pillar-ia"
              className="hidden"
              aria-hidden="true"
            >
              Copilote
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
