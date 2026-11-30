// @ts-check
import React, { useMemo, useState } from "react";
import { AlertTriangle, Check, ChevronRight, Plus } from "lucide-react";
import {
  CHARGE_CATEGORIES,
  CHARGE_LABELS,
  emptyBien,
  emptyLocataire,
  missingFieldsForBien,
  summarizeRealEstate,
  chargesByCategory,
  loyerAttendu,
  loyerEncaisse,
  loyersEnRetard,
} from "../data/realEstate.js";

/**
 * Immobilier utilisateur — blank slate, vues trésorerie / rentabilité / fiscal.
 * @param {{
 *   biens: any[],
 *   onChange: (biens: any[]) => void,
 *   C: Record<string, string>,
 *   eur: (n: number) => string,
 *   Carte: React.ComponentType<any>,
 *   Sheet: React.ComponentType<any>,
 *   Pastille?: React.ComponentType<any>,
 *   Titre?: React.ComponentType<any>,
 * }} props
 */
export function RealEstatePanel({ biens, onChange, C, eur, Carte, Sheet, Titre }) {
  const [vue, setVue] = useState(/** @type {"tresorerie"|"rentabilite"|"fiscal"} */ ("tresorerie"));
  const [sheet, setSheet] = useState(/** @type {any|null} */ (null));
  const [mode, setMode] = useState(/** @type {"view"|"edit"|"create"} */ ("view"));
  const summary = useMemo(() => summarizeRealEstate(biens), [biens]);

  const ouvrirCreate = () => {
    setSheet(emptyBien({ nom: "", adresse: "" }));
    setMode("create");
  };

  const ouvrirBien = (b) => {
    setSheet({ ...b });
    setMode("view");
  };

  const sauver = (next) => {
    if (mode === "create") {
      onChange([...(biens || []), next]);
    } else {
      onChange((biens || []).map((b) => (b.id === next.id ? next : b)));
    }
    setSheet(null);
  };

  const supprimer = (id) => {
    onChange((biens || []).filter((b) => b.id !== id));
    setSheet(null);
  };

  const tabs = [
    { id: "tresorerie", label: "Trésorerie" },
    { id: "rentabilite", label: "Rentabilité" },
    { id: "fiscal", label: "Fiscal" },
  ];

  return (
    <div className="mb-8">
      {Titre ? (
        <Titre eyebrow="Immobilier">Tes biens</Titre>
      ) : (
        <h2 className="nt-display text-xl mb-4" style={{ color: C.ink }}>
          Tes biens
        </h2>
      )}

      <div className="flex gap-2 mb-4 overflow-x-auto" role="tablist" aria-label="Vues immobilier">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={vue === t.id}
            onClick={() => setVue(/** @type {any} */ (t.id))}
            className="rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap min-h-[40px]"
            style={{
              background: vue === t.id ? C.brand : C.surface,
              color: vue === t.id ? "#fff" : C.ink,
              border: `1px solid ${vue === t.id ? C.brand : C.line}`,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {summary.biensCount === 0 ? (
        <div
          className="rounded-2xl p-5 mb-4"
          style={{ background: C.surface, border: `1px solid ${C.line}` }}
          data-testid="immo-empty"
        >
          <div className="text-sm font-medium mb-1" style={{ color: C.ink }}>
            Aucun bien pour l&apos;instant
          </div>
          <p className="text-xs mb-4 leading-relaxed" style={{ color: C.muted }}>
            Ajoute ton premier logement pour suivre loyers, charges et crédit — sans données d&apos;exemple.
          </p>
          <button
            type="button"
            onClick={ouvrirCreate}
            className="nt-action w-full rounded-xl py-3 text-sm font-medium flex items-center justify-center gap-2 min-h-[48px]"
            style={{ background: C.brand, color: "#fff" }}
          >
            <Plus size={16} aria-hidden="true" />
            Ajouter un bien
          </button>
        </div>
      ) : (
        <>
          <Carte className="p-4 mb-4">
            {vue === "tresorerie" && (
              <div className="space-y-2 text-sm">
                <Row C={C} label="Loyers attendus / mois" value={eur(summary.loyerAttendu)} status={summary.confidence} />
                <Row C={C} label="Loyers encaissés" value={eur(summary.loyerEncaisse)} />
                <Row C={C} label="Retards" value={eur(summary.loyerRetard)} alert={summary.loyerRetard > 0} />
                <Row C={C} label="Charges" value={eur(summary.chargesMensuelles)} />
                <Row C={C} label="Crédit (mensualités)" value={eur(summary.creditMensuel)} />
                <Row
                  C={C}
                  label="Cashflow mensuel"
                  value={summary.cashflowMensuel == null ? "—" : eur(summary.cashflowMensuel)}
                  emphasize
                />
              </div>
            )}
            {vue === "rentabilite" && (
              <div className="space-y-2 text-sm">
                <p className="text-xs mb-2" style={{ color: C.muted }}>
                  Indicateur simple (loyers − charges, hors fiscalité).{" "}
                  {summary.confidence !== "CONFIRMED" && (
                    <span style={{ color: C.missingFg }}>Estimation — données manquantes.</span>
                  )}
                </p>
                <Row
                  C={C}
                  label="Résultat annuel indicatif"
                  value={
                    summary.rentabiliteAnnuelleIndicative == null
                      ? "Info manquante"
                      : eur(summary.rentabiliteAnnuelleIndicative)
                  }
                  status={summary.rentabiliteAnnuelleIndicative == null ? "MISSING_INFORMATION" : summary.confidence}
                />
                <Row C={C} label="Biens" value={String(summary.biensCount)} />
                <Row C={C} label="Locataires" value={String(summary.locatairesCount)} />
              </div>
            )}
            {vue === "fiscal" && (
              <div className="space-y-2 text-sm">
                <p className="text-xs mb-2" style={{ color: C.muted }}>
                  Précompte et pièces pour la déclaration — les moteurs fiscaux restent séparés.
                </p>
                <Row
                  C={C}
                  label="Champs manquants"
                  value={String(summary.missingCount)}
                  status={summary.missingCount ? "MISSING_INFORMATION" : "CONFIRMED"}
                />
                {(biens || []).map((b) => (
                  <div key={b.id} className="pt-2" style={{ borderTop: `1px solid ${C.line}` }}>
                    <div className="font-medium text-xs mb-1" style={{ color: C.ink }}>
                      {b.nom || "Bien sans nom"}
                    </div>
                    <div className="text-xs" style={{ color: C.muted }}>
                      Précompte :{" "}
                      {b.precompte?.montant != null ? eur(b.precompte.montant) : (
                        <span style={{ color: C.missingFg }}>info manquante</span>
                      )}
                      {b.credit ? " · crédit en cours" : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Carte>

          <div className="space-y-2 mb-4">
            {(biens || []).map((b) => {
              const miss = missingFieldsForBien(b);
              const retard = loyersEnRetard(b);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => ouvrirBien(b)}
                  className="w-full text-left rounded-2xl p-4 flex items-start justify-between gap-3 min-h-[56px]"
                  style={{ background: C.surface, border: `1px solid ${C.line}` }}
                >
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate" style={{ color: C.ink }}>
                      {b.nom || "Bien sans nom"}
                    </div>
                    <div className="text-xs mt-0.5 truncate" style={{ color: C.muted }}>
                      {(b.locataires || []).length} locataire{(b.locataires || []).length > 1 ? "s" : ""}
                      {loyerAttendu(b) != null ? ` · ${eur(loyerAttendu(b))} attendu` : " · loyer manquant"}
                      {retard > 0 ? ` · ${eur(retard)} en retard` : ""}
                    </div>
                    {miss.length > 0 && (
                      <div className="text-xs mt-1" style={{ color: C.missingFg }}>
                        {miss.length} info{miss.length > 1 ? "s" : ""} manquante{miss.length > 1 ? "s" : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {retard > 0 ? (
                      <AlertTriangle size={16} style={{ color: C.alert }} aria-label="Retard" />
                    ) : miss.length === 0 ? (
                      <Check size={16} style={{ color: C.mine }} aria-label="Complet" />
                    ) : null}
                    <ChevronRight size={16} style={{ color: C.muted }} />
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={ouvrirCreate}
            className="nt-action w-full rounded-xl py-3 text-sm font-medium flex items-center justify-center gap-2 min-h-[48px] mb-2"
            style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
          >
            <Plus size={16} />
            Ajouter un bien
          </button>
        </>
      )}

      <Sheet
        open={!!sheet}
        onClose={() => setSheet(null)}
        titre={mode === "create" ? "Nouveau bien" : sheet?.nom || "Bien"}
      >
        {sheet && (
          <BienEditor
            bien={sheet}
            mode={mode}
            setMode={setMode}
            C={C}
            eur={eur}
            onSave={sauver}
            onDelete={mode === "create" ? null : () => supprimer(sheet.id)}
          />
        )}
      </Sheet>
    </div>
  );
}

function Row({ C, label, value, status, alert, emphasize }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span style={{ color: C.muted }}>{label}</span>
      <span
        className="nt-mono text-right"
        style={{
          color: alert ? C.alert : emphasize ? C.mine : C.ink,
          fontWeight: emphasize ? 600 : 400,
        }}
      >
        {value}
        {status === "MISSING_INFORMATION" && (
          <span className="block text-[10px] font-sans" style={{ color: C.missingFg }}>
            Info manquante
          </span>
        )}
        {status === "ESTIMATE" && (
          <span className="block text-[10px] font-sans" style={{ color: C.l1 }}>
            Estimation
          </span>
        )}
      </span>
    </div>
  );
}

function BienEditor({ bien, mode, setMode, C, eur, onSave, onDelete }) {
  const [draft, setDraft] = useState(bien);
  const editable = mode === "edit" || mode === "create";

  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const addLocataire = () => {
    setDraft((d) => ({
      ...d,
      locataires: [...(d.locataires || []), emptyLocataire({ logementId: d.id })],
    }));
  };

  const addCharge = () => {
    setDraft((d) => ({
      ...d,
      charges: [
        ...(d.charges || []),
        { id: `ch-${Date.now()}`, categorie: "autre", montant: null, label: "", estime: true },
      ],
    }));
  };

  if (!editable) {
    const miss = missingFieldsForBien(draft);
    const byCat = chargesByCategory(draft);
    return (
      <div className="space-y-4">
        <div>
          <div className="text-sm font-medium" style={{ color: C.ink }}>
            {draft.nom || "Sans nom"}
          </div>
          <div className="text-xs" style={{ color: C.muted }}>
            {draft.adresse || <span style={{ color: C.missingFg }}>Adresse manquante</span>}
          </div>
        </div>
        <div className="text-sm space-y-1">
          <div>
            Attendu : {loyerAttendu(draft) != null ? eur(loyerAttendu(draft)) : <span style={{ color: C.missingFg }}>manquant</span>}
          </div>
          <div>Encaissé : {eur(loyerEncaisse(draft))}</div>
          <div style={{ color: loyersEnRetard(draft) > 0 ? C.alert : C.ink }}>
            Retards : {eur(loyersEnRetard(draft))}
          </div>
        </div>
        {(draft.locataires || []).length > 0 && (
          <div>
            <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
              Locataires
            </div>
            <ul className="space-y-2 text-sm">
              {(draft.locataires || []).map((l) => (
                <li key={l.id} style={{ color: C.ink }}>
                  {l.nom || "Locataire"} · {l.loyerMensuel != null ? eur(l.loyerMensuel) : "—"} · {l.statutLoyer || "attendu"}
                </li>
              ))}
            </ul>
          </div>
        )}
        {Object.keys(byCat).length > 0 && (
          <div>
            <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
              Charges
            </div>
            <ul className="space-y-1 text-sm">
              {Object.entries(byCat).map(([k, v]) => (
                <li key={k} className="flex justify-between">
                  <span style={{ color: C.muted }}>{CHARGE_LABELS[k] || k}</span>
                  <span className="nt-mono">
                    {eur(v.total)}
                    {v.estime ? " · est." : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {draft.credit && (
          <div className="text-sm">
            <div className="nt-eyebrow mb-2" style={{ color: C.muted }}>
              Crédit hypothécaire
            </div>
            <div>Restant : {draft.credit.montantRestant != null ? eur(draft.credit.montantRestant) : "—"}</div>
            <div>Mensualité : {draft.credit.mensualite != null ? eur(draft.credit.mensualite) : "—"}</div>
          </div>
        )}
        {miss.length > 0 && (
          <div className="rounded-xl p-3 text-xs" style={{ background: C.missingSoft, color: C.missingFg }}>
            {miss.map((m) => m.label).join(" · ")}
          </div>
        )}
        <button
          type="button"
          onClick={() => setMode("edit")}
          className="nt-action w-full rounded-xl py-3 text-sm font-medium min-h-[48px]"
          style={{ background: C.brand, color: "#fff" }}
        >
          Modifier
        </button>
        {onDelete && (
          <button type="button" onClick={onDelete} className="w-full text-sm py-2" style={{ color: C.alert }}>
            Supprimer ce bien
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Field label="Nom" C={C}>
        <input
          value={draft.nom || ""}
          onChange={(e) => set({ nom: e.target.value })}
          className="w-full rounded-xl px-3 py-3 text-sm min-h-[48px]"
          style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink }}
          placeholder="Ex. Appartement Ixelles"
        />
      </Field>
      <Field label="Adresse" C={C}>
        <input
          value={draft.adresse || ""}
          onChange={(e) => set({ adresse: e.target.value })}
          className="w-full rounded-xl px-3 py-3 text-sm min-h-[48px]"
          style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink }}
          placeholder="Rue, code postal, commune"
        />
      </Field>
      <Field label="Loyer attendu / mois (€)" C={C}>
        <input
          inputMode="decimal"
          value={draft.loyerAttenduMensuel ?? ""}
          onChange={(e) =>
            set({ loyerAttenduMensuel: e.target.value === "" ? null : Number(String(e.target.value).replace(",", ".")) })
          }
          className="w-full rounded-xl px-3 py-3 text-sm min-h-[48px]"
          style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink }}
        />
      </Field>
      <Field label="Loyer encaissé ce mois (€)" C={C}>
        <input
          inputMode="decimal"
          value={draft.loyerEncaisseMensuel ?? ""}
          onChange={(e) =>
            set({ loyerEncaisseMensuel: e.target.value === "" ? null : Number(String(e.target.value).replace(",", ".")) })
          }
          className="w-full rounded-xl px-3 py-3 text-sm min-h-[48px]"
          style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink }}
        />
      </Field>

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="nt-eyebrow" style={{ color: C.muted }}>
            Locataires
          </span>
          <button type="button" onClick={addLocataire} className="text-xs font-medium" style={{ color: C.link }}>
            + Locataire
          </button>
        </div>
        {(draft.locataires || []).map((l, idx) => (
          <div key={l.id} className="rounded-xl p-3 mb-2 space-y-2" style={{ background: C.paper }}>
            <input
              value={l.nom || ""}
              onChange={(e) => {
                const locataires = [...draft.locataires];
                locataires[idx] = { ...l, nom: e.target.value };
                set({ locataires });
              }}
              placeholder="Nom"
              className="w-full rounded-lg px-2 py-2 text-sm min-h-[44px]"
              style={{ border: `1px solid ${C.line}`, color: C.ink }}
            />
            <div className="flex gap-2">
              <input
                inputMode="decimal"
                value={l.loyerMensuel ?? ""}
                onChange={(e) => {
                  const locataires = [...draft.locataires];
                  locataires[idx] = {
                    ...l,
                    loyerMensuel: e.target.value === "" ? null : Number(String(e.target.value).replace(",", ".")),
                  };
                  set({ locataires });
                }}
                placeholder="Loyer"
                className="flex-1 rounded-lg px-2 py-2 text-sm min-h-[44px]"
                style={{ border: `1px solid ${C.line}`, color: C.ink }}
              />
              <select
                value={l.statutLoyer || "attendu"}
                onChange={(e) => {
                  const locataires = [...draft.locataires];
                  locataires[idx] = { ...l, statutLoyer: e.target.value };
                  set({ locataires });
                }}
                className="rounded-lg px-2 py-2 text-sm min-h-[44px]"
                style={{ border: `1px solid ${C.line}`, color: C.ink, background: C.surface }}
              >
                <option value="attendu">Attendu</option>
                <option value="encaisse">Encaissé</option>
                <option value="en_retard">En retard</option>
                <option value="vacant">Vacant</option>
              </select>
            </div>
          </div>
        ))}
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="nt-eyebrow" style={{ color: C.muted }}>
            Charges
          </span>
          <button type="button" onClick={addCharge} className="text-xs font-medium" style={{ color: C.link }}>
            + Charge
          </button>
        </div>
        {(draft.charges || []).map((c, idx) => (
          <div key={c.id} className="flex gap-2 mb-2">
            <select
              value={c.categorie}
              onChange={(e) => {
                const charges = [...draft.charges];
                charges[idx] = { ...c, categorie: e.target.value };
                set({ charges });
              }}
              className="flex-1 rounded-lg px-2 py-2 text-sm min-h-[44px]"
              style={{ border: `1px solid ${C.line}`, color: C.ink, background: C.surface }}
            >
              {CHARGE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CHARGE_LABELS[cat]}
                </option>
              ))}
            </select>
            <input
              inputMode="decimal"
              value={c.montant ?? ""}
              onChange={(e) => {
                const charges = [...draft.charges];
                charges[idx] = {
                  ...c,
                  montant: e.target.value === "" ? null : Number(String(e.target.value).replace(",", ".")),
                  estime: false,
                };
                set({ charges });
              }}
              placeholder="€"
              className="w-24 rounded-lg px-2 py-2 text-sm min-h-[44px]"
              style={{ border: `1px solid ${C.line}`, color: C.ink }}
            />
          </div>
        ))}
      </div>

      <Field label="Crédit — mensualité (€)" C={C}>
        <input
          inputMode="decimal"
          value={draft.credit?.mensualite ?? ""}
          onChange={(e) => {
            const mensualite = e.target.value === "" ? null : Number(String(e.target.value).replace(",", "."));
            set({
              credit:
                mensualite == null && !draft.credit?.montantRestant
                  ? null
                  : {
                      montantRestant: draft.credit?.montantRestant ?? null,
                      mensualite,
                      taux: draft.credit?.taux ?? null,
                      echeance: draft.credit?.echeance ?? null,
                    },
            });
          }}
          className="w-full rounded-xl px-3 py-3 text-sm min-h-[48px]"
          style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink }}
        />
      </Field>
      <Field label="Crédit — restant dû (€)" C={C}>
        <input
          inputMode="decimal"
          value={draft.credit?.montantRestant ?? ""}
          onChange={(e) => {
            const montantRestant = e.target.value === "" ? null : Number(String(e.target.value).replace(",", "."));
            set({
              credit:
                montantRestant == null && !draft.credit?.mensualite
                  ? null
                  : {
                      montantRestant,
                      mensualite: draft.credit?.mensualite ?? null,
                      taux: draft.credit?.taux ?? null,
                      echeance: draft.credit?.echeance ?? null,
                    },
            });
          }}
          className="w-full rounded-xl px-3 py-3 text-sm min-h-[48px]"
          style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink }}
        />
      </Field>
      <Field label="Précompte immobilier (€ / an)" C={C}>
        <input
          inputMode="decimal"
          value={draft.precompte?.montant ?? ""}
          onChange={(e) =>
            set({
              precompte: {
                ...draft.precompte,
                montant: e.target.value === "" ? null : Number(String(e.target.value).replace(",", ".")),
                echeance: draft.precompte?.echeance ?? null,
                statut: draft.precompte?.statut ?? null,
              },
            })
          }
          className="w-full rounded-xl px-3 py-3 text-sm min-h-[48px]"
          style={{ border: `1px solid ${C.line}`, background: C.paper, color: C.ink }}
        />
      </Field>

      <button
        type="button"
        onClick={() => onSave(draft)}
        className="nt-action w-full rounded-xl py-3.5 text-sm font-medium min-h-[48px]"
        style={{ background: C.brand, color: "#fff" }}
      >
        Enregistrer
      </button>
      {mode === "edit" && (
        <button type="button" onClick={() => setMode("view")} className="w-full text-sm py-2" style={{ color: C.muted }}>
          Annuler
        </button>
      )}
    </div>
  );
}

function Field({ label, C, children }) {
  return (
    <label className="block">
      <span className="text-xs mb-1.5 block" style={{ color: C.muted }}>
        {label}
      </span>
      {children}
    </label>
  );
}
