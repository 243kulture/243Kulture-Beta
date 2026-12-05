import { isPremiumTier } from "../engine/premium.js";
import React, { useMemo, useState } from "react";
import { checkExpenseFull } from "../engine/jovataxCheck.js";
import { buildSimplifieFiscalWorkspace } from "./simplifieFiscalOrchestration.js";
import { CheckFlagsPanel } from "./CheckFlagsPanel.jsx";
import { SimulationV1Sheet } from "./SimulationV1Sheet.jsx";
import { AlertTriangle } from "lucide-react";
import { fiscalResultLabel, fiscalResultState } from "./moneyDisplay.js";
import { profilePanesVisibility } from "./particulierJourney.js";

/**
 * Hub fiscal Simplifié (P1/P2) — moteurs déterministes, pas de bascule workspace Indépendant.
 * @param {{
 *   taxState: any,
 *   profilFiscal: any,
 *   plan: "essentiel"|"premium",
 *   onUpgrade: () => void,
 *   onRepondre?: () => void,
 *   ConseilsFiscaux: React.ComponentType<any>,
 *   StatutConfiance: React.ComponentType<any>,
 *   Carte: React.ComponentType<any>,
 *   C: Record<string, string>,
 *   eur: (n: number) => string,
 *   eur0: (n: number) => string,
 * }} props
 */
export function SimplifieFiscalHub({
  taxState,
  profilFiscal,
  plan,
  onUpgrade,
  onRepondre,
  ConseilsFiscaux,
  StatutConfiance,
  Carte,
  C,
  eur,
  eur0,
}) {
  const [depensesSalarie, setDepensesSalarie] = useState([]);
  const [depensesPro, setDepensesPro] = useState([]);
  const [caAccessoire, setCaAccessoire] = useState("");
  const [mMarchand, setMMarchand] = useState("");
  const [mNote, setMNote] = useState("");
  const [mMontant, setMMontant] = useState("");
  const [checkCible, setCheckCible] = useState("salarie");
  const [sheetSimulation, setSheetSimulation] = useState(false);
  /** Replié par défaut — 1er écran impôts reste court (mobile). */
  const [ouvert, setOuvert] = useState(false);
  const panes = profilePanesVisibility(taxState);

  const caRaw = String(caAccessoire).trim();
  const caParsed = caRaw === "" ? null : parseFloat(caRaw.replace(",", "."));
  const caNum = caParsed != null && Number.isFinite(caParsed) ? caParsed : 0;
  const hasCaInput = caParsed != null && Number.isFinite(caParsed);

  const workspace = useMemo(
    () =>
      buildSimplifieFiscalWorkspace({
        taxState,
        profilFiscal,
        depensesSalarie,
        depensesPro,
        caAccessoireAnnuelHt: caNum,
        plan,
      }),
    [taxState, profilFiscal, depensesSalarie, depensesPro, caNum, plan]
  );

  const mMontantNum = parseFloat(String(mMontant).replace(",", ".")) || 0;
  const controleDepense =
    mMarchand && mMontantNum > 0
      ? checkExpenseFull(
          {
            marchand: mMarchand,
            note: mNote,
            ttc: mMontantNum,
            tva: mMontantNum > 0 ? mMontantNum - mMontantNum / 1.21 : 0,
            date: new Date().toISOString().slice(0, 10),
          },
          {
            existing: checkCible === "pro" ? depensesPro : depensesSalarie,
            marginalRate: workspace.primaryDashboard.result.analysis?.marginalBurden,
            profile: profilFiscal,
          }
        ).result
      : null;

  const enregistrerDepense = () => {
    if (!controleDepense || mMontantNum <= 0) return;
    const row = {
      id: `D-S-${Date.now()}`,
      marchand: mMarchand,
      note: mNote,
      ttc: mMontantNum,
      tva: mMontantNum - mMontantNum / 1.21,
      date: new Date().toISOString().slice(0, 10),
    };
    if (checkCible === "pro") setDepensesPro((d) => [row, ...d]);
    else setDepensesSalarie((d) => [row, ...d]);
    setMMarchand("");
    setMNote("");
    setMMontant("");
  };

  const simBase = workspace.primaryDashboard.result.analysis?.annual;

  return (
    <Carte className="p-4 mb-5">
      <button type="button" className="w-full text-left flex items-center justify-between gap-2" onClick={() => setOuvert(!ouvert)}>
        <div>
          <div className="text-sm font-medium" style={{ color: C.ink }}>Synthèse fiscale (parcours simplifié)</div>
          <div className="text-xs mt-0.5" style={{ color: C.muted }}>
            IPP, Check, Alertes, conseils et simulation — sans passer par le workspace indépendant.
          </div>
        </div>
        <span className="text-xs" style={{ color: C.muted }}>{ouvert ? "Réduire" : "Ouvrir"}</span>
      </button>

      {ouvert && (
        <div className="mt-4 space-y-4 border-t pt-4" style={{ borderColor: C.line }}>
          {workspace.unified && (
            <div className="rounded-xl p-3 text-xs" style={{ background: C.paper }}>
              <div className="font-medium mb-2" style={{ color: C.ink }}>Vue globale indicative (mixte)</div>
              <p className="mb-2 opacity-80">{workspace.unified.disclaimer}</p>
              <ul className="space-y-1 mb-2">
                {workspace.unified.rows.map((r) => (
                  <li key={r.source} className="flex justify-between gap-2">
                    <span>{r.label} <span className="opacity-60">({r.confidence})</span></span>
                    <span className="nt-mono">{eur(r.provisionAnnuelle)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between font-medium pt-2" style={{ borderTop: `1px solid ${C.line}` }}>
                <span>Total provisions (somme)</span>
                <span className="nt-mono">{eur(workspace.unified.totalProvisionIndicative)}</span>
              </div>
            </div>
          )}

          {panes.showCaHtva && (
            <div data-testid="ca-htva-accessoire">
              <label className="text-xs block mb-1" style={{ color: C.muted }}>
                Chiffre d&apos;affaires accessoire HTVA annuel (estimation, optionnel)
              </label>
              <input
                value={caAccessoire}
                onChange={(e) => setCaAccessoire(e.target.value)}
                inputMode="decimal"
                placeholder="ex. 12 000"
                className="w-full rounded-xl px-3 py-2 text-sm nt-mono"
                style={{ background: C.paper, border: `1px solid ${C.line}` }}
              />
              {!hasCaInput && (
                <p className="text-xs mt-1" style={{ color: C.muted }}>
                  Sans montant saisi : pas d&apos;estimation CA — jamais affiché comme 0 €.
                </p>
              )}
            </div>
          )}

          {workspace.slices.map((slice) => {
            const provision = slice.dashboard.result.analysis?.annual?.provision;
            const hasInputs = slice.selfEmployed ? hasCaInput || (slice.dashboard.result.analysis?.annual?.revenue > 0) : false;
            const resultState = fiscalResultState({
              confidenceStatus: slice.dashboard.confidence?.status,
              amount: hasInputs || provision != null ? provision : null,
              hasInputs: hasInputs || (slice.dashboard.confidence?.status === "CONFIRMED"),
            });
            const provisionDisplay =
              resultState === "missing" && !hasInputs && !slice.selfEmployed
                ? "Info manquante"
                : eur(provision);
            return (
            <div key={slice.source} className="rounded-xl p-3 text-xs" style={{ background: "#f6f4ef" }} data-testid={`fiscal-slice-${slice.source}`}>
              <div className="font-medium mb-1">{slice.label}</div>
              <div className="text-xs mb-1" style={{ color: C.muted }} data-testid={`fiscal-state-${slice.source}`}>
                {fiscalResultLabel(resultState)}
              </div>
              <StatutConfiance confiance={slice.dashboard.confidence} />
              {slice.net.hidden ? (
                <p className="mt-2 opacity-90">{slice.net.disclaimer}</p>
              ) : (
                <p className="mt-2">
                  Net disponible indicatif (pro) : <strong className="nt-mono">{eur0(slice.net.netDisponible)}</strong>
                  <span className="block opacity-70 mt-1">{slice.net.disclaimer}</span>
                </p>
              )}
              <p className="mt-1 opacity-70" data-testid={`fiscal-provision-${slice.source}`}>
                Provision annuelle estimée : {provisionDisplay}
              </p>
            </div>
            );
          })}

          {workspace.alertes.length > 0 && (
            <div>
              <div className="text-xs font-medium mb-2" style={{ color: C.ink }}>Jovatax Alert</div>
              <ul className="space-y-2">
                {workspace.alertes.slice(0, 4).map((a) => (
                  <li key={a.id} className="text-xs flex gap-2" style={{ color: a.severity === "urgent" ? C.alert : C.l1 }}>
                    <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                    <span><strong>{a.title}</strong> — {a.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <div className="text-xs font-medium mb-2" style={{ color: C.ink }}>Jovatax Check — dépense</div>
            {taxState.modules.selfEmployedTax && (
              <div className="flex gap-2 mb-2">
                {["salarie", "pro"].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCheckCible(k)}
                    className="text-xs px-3 py-1 rounded-full"
                    style={{
                      background: checkCible === k ? C.ink : C.paper,
                      color: checkCible === k ? "#fff" : C.ink,
                    }}
                  >
                    {k === "salarie" ? "Frais salarié" : "Charge pro accessoire"}
                  </button>
                ))}
              </div>
            )}
            <input
              className="w-full rounded-xl px-3 py-2 text-sm mb-2"
              placeholder="Marchand"
              value={mMarchand}
              onChange={(e) => setMMarchand(e.target.value)}
              style={{ background: C.paper, border: `1px solid ${C.line}` }}
            />
            <input
              className="w-full rounded-xl px-3 py-2 text-sm mb-2"
              placeholder="Note (ex. frais de train)"
              value={mNote}
              onChange={(e) => setMNote(e.target.value)}
              style={{ background: C.paper, border: `1px solid ${C.line}` }}
            />
            <input
              className="w-full rounded-xl px-3 py-2 text-sm mb-2 nt-mono"
              placeholder="Montant TTC"
              value={mMontant}
              onChange={(e) => setMMontant(e.target.value)}
              inputMode="decimal"
              style={{ background: C.paper, border: `1px solid ${C.line}` }}
            />
            <CheckFlagsPanel flags={controleDepense?.flags} />
            <button
              type="button"
              disabled={!controleDepense}
              onClick={enregistrerDepense}
              className="w-full rounded-xl py-2 text-sm font-medium mt-2"
              style={{ background: C.ink, color: "#fff", opacity: controleDepense ? 1 : 0.5 }}
            >
              Enregistrer pour la synthèse
            </button>
          </div>

          <ConseilsFiscaux
            tableau={workspace.primaryDashboard}
            conseils={workspace.conseils}
            profil={profilFiscal}
            plan={plan}
            onRepondre={
              onRepondre ||
              (() => {
                /* BETA: sans callback parent, ouvrir la simulation Premium si dispo — jamais noop silencieux */
                if (isPremiumTier(plan)) setSheetSimulation(true);
              })
            }
            onUpgrade={onUpgrade}
            onOpenSimulation={isPremiumTier(plan) ? () => setSheetSimulation(true) : undefined}
            revenueLabel="revenus estimés"
          />

          <p className="text-xs opacity-70">
            Les montants proviennent des moteurs Jovatax (TaxEngine, AdvisorEngine, SimulationEngine) — pas d&apos;IA générative pour les chiffres.
          </p>
        </div>
      )}

      <SimulationV1Sheet
        open={sheetSimulation}
        onClose={() => setSheetSimulation(false)}
        baseScenario={{
          revenue: simBase?.revenue ?? 0,
          expenses: simBase?.expenses ?? 0,
          taxpayerType: workspace.slices[0].taxpayerType === "particulier" ? "salarie" : workspace.slices[0].taxpayerType,
        }}
      />
    </Carte>
  );
}
