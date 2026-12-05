// @ts-check
import React, { useState } from "react";
import {
  PRO_SITUATION_OPTIONS,
  PRO_SITUATION_AUTRE_OPTIONS,
  availableCumulChips,
  applyCumulSelection,
} from "./progressiveFlow.js";

/**
 * @param {{
 *   C: Record<string, string>,
 *   Titre: React.ComponentType<{ eyebrow?: string, children: React.ReactNode }>,
 *   onRetour?: (() => void) | null,
 *   children: React.ReactNode,
 *   eyebrow: string,
 *   title: string,
 *   hint?: string,
 * }} props
 */
function OnboardingShell({ C, Titre, onRetour, children, eyebrow, title, hint }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10 nt-safe-top nt-safe-bottom">
      <div className="w-full max-w-md md:max-w-lg">
        {onRetour && (
          <button type="button" onClick={onRetour} className="text-sm mb-6" style={{ color: C.muted }}>
            ← Retour
          </button>
        )}
        <Titre eyebrow={eyebrow}>{title}</Titre>
        {hint ? (
          <p className="text-xs mb-4" style={{ color: C.muted }}>
            {hint}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}

/**
 * @param {{
 *   C: Record<string, string>,
 *   selected: boolean,
 *   onClick: () => void,
 *   title: string,
 *   body?: string,
 * }} props
 */
function ChoiceButton({ C, selected, onClick, title, body }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="nt-action w-full text-left p-5 rounded-2xl"
      style={{
        background: selected ? C.brand : C.surface,
        color: selected ? "#fff" : C.ink,
        border: `1px solid ${selected ? C.brand : C.line}`,
      }}
    >
      <div className="font-medium">{title}</div>
      {body ? (
        <div className="text-sm mt-0.5" style={{ color: selected ? "rgba(255,255,255,.75)" : C.muted }}>
          {body}
        </div>
      ) : null}
    </button>
  );
}

/** Q1 — Indépendant oui / non */
export function ChoixIndep({ C, Titre, onChoisir, onDeconnecter }) {
  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10 nt-safe-top nt-safe-bottom">
      <div className="w-full max-w-md md:max-w-lg">
        <div className="mb-8 text-center">
          <div className="nt-display text-2xl md:text-3xl mb-1" style={{ color: C.ink }}>
            jovatax
          </div>
          <div className="text-sm" style={{ color: C.muted }}>
            ta compta, sans compta
          </div>
        </div>
        <Titre eyebrow="Pour commencer">Es-tu indépendant·e ?</Titre>
        <p className="text-xs mb-4" style={{ color: C.muted }}>
          Une question à la fois. Tu pourras cumuler d&apos;autres situations ensuite — rien n&apos;est figé.
        </p>
        <div className="space-y-3" data-testid="onboarding-indep">
          <ChoiceButton
            C={C}
            selected={false}
            onClick={() => onChoisir(true)}
            title="Oui"
            body="Activité indépendante, profession libérale, société ou ASBL que tu gères."
          />
          <ChoiceButton
            C={C}
            selected={false}
            onClick={() => onChoisir(false)}
            title="Non"
            body="Salarié, ouvrier, demandeur d'emploi, CPAS, pensionné ou sans revenu pro."
          />
        </div>
        <p className="text-xs mt-4 text-center" style={{ color: C.muted }}>
          Bêta privée invite-only — moteurs fiscaux réels, pas de simulation déguisée.
        </p>
        {onDeconnecter && (
          <button
            type="button"
            onClick={onDeconnecter}
            className="w-full text-center text-sm mt-6"
            style={{ color: C.muted }}
          >
            Se déconnecter
          </button>
        )}
      </div>
    </div>
  );
}

/** Q2a — Régime */
export function ChoixRegime({ C, Titre, onChoisir, onRetour }) {
  return (
    <OnboardingShell
      C={C}
      Titre={Titre}
      onRetour={onRetour}
      eyebrow="Indépendant"
      title="À quel titre ?"
      hint="Complémentaire = à côté d'un autre statut. Principal = activité principale."
    >
      <div className="space-y-3" data-testid="onboarding-regime">
        <ChoiceButton
          C={C}
          selected={false}
          onClick={() => onChoisir("complementaire")}
          title="Complémentaire"
          body="À côté d'un salaire, du chômage, d'une pension…"
        />
        <ChoiceButton
          C={C}
          selected={false}
          onClick={() => onChoisir("principal")}
          title="À titre principal"
          body="C'est ton activité professionnelle principale."
        />
      </div>
    </OnboardingShell>
  );
}

/** Q2b — Structure PP / société / ASBL entité */
export function ChoixStructure({ C, Titre, onChoisir, onRetour }) {
  return (
    <OnboardingShell
      C={C}
      Titre={Titre}
      onRetour={onRetour}
      eyebrow="Structure"
      title="Sous quelle forme ?"
      hint="ASBL ici = l'association que tu gères (entité), pas un emploi salarié dans une ASBL."
    >
      <div className="space-y-3" data-testid="onboarding-structure">
        <ChoiceButton
          C={C}
          selected={false}
          onClick={() => onChoisir("pp")}
          title="Personne physique"
          body="Indépendant en nom propre (pas de société)."
        />
        <ChoiceButton
          C={C}
          selected={false}
          onClick={() => onChoisir("societe")}
          title="Société"
          body="SRL, SA, etc. — tu factures via la société."
        />
        <ChoiceButton
          C={C}
          selected={false}
          onClick={() => onChoisir("asbl")}
          title="ASBL (entité)"
          body="Association sans but lucratif que tu administres."
        />
      </div>
    </OnboardingShell>
  );
}

/** Q2c — Identité légère société / ASBL (Settings complets = Étape 3) */
export function ChoixEntityIdentity({ C, Titre, onChoisir, onRetour, initial }) {
  const [name, setName] = useState(initial?.name || "");
  const [bce, setBce] = useState(initial?.bce || "");

  return (
    <OnboardingShell
      C={C}
      Titre={Titre}
      onRetour={onRetour}
      eyebrow="Identité"
      title="Nom et n° d'entreprise ?"
      hint="Optionnel pour l'instant — tu pourras compléter plus tard dans les paramètres entreprise."
    >
      <div className="space-y-3 mb-6" data-testid="onboarding-entity">
        <label className="block text-sm">
          <span className="text-xs" style={{ color: C.muted }}>
            Nom légal
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
            style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
            placeholder="Ex. Ma SRL / Mon ASBL"
            autoComplete="organization"
          />
        </label>
        <label className="block text-sm">
          <span className="text-xs" style={{ color: C.muted }}>
            N° BCE / entreprise (optionnel)
          </span>
          <input
            type="text"
            value={bce}
            onChange={(e) => setBce(e.target.value)}
            className="mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
            style={{ background: C.surface, border: `1px solid ${C.line}`, color: C.ink }}
            placeholder="BE0123.456.789"
            autoComplete="off"
          />
        </label>
      </div>
      <button
        type="button"
        onClick={() =>
          onChoisir({
            name: name.trim() || null,
            bce: bce.trim() || null,
          })
        }
        className="nt-action w-full rounded-2xl py-3.5 font-medium"
        style={{ background: C.brand, color: "#fff" }}
      >
        Continuer
      </button>
      <button
        type="button"
        onClick={() => onChoisir({ name: null, bce: null })}
        className="w-full text-center text-sm mt-3"
        style={{ color: C.muted }}
      >
        Passer pour l&apos;instant
      </button>
    </OnboardingShell>
  );
}

/** Q3 — Situation professionnelle (non indépendant) */
export function ChoixProSituation({ C, Titre, onChoisir, onRetour }) {
  const [showAutre, setShowAutre] = useState(false);

  if (showAutre) {
    return (
      <OnboardingShell
        C={C}
        Titre={Titre}
        onRetour={() => setShowAutre(false)}
        eyebrow="Situation"
        title="Précise « autre »"
      >
        <div className="space-y-3" data-testid="onboarding-pro-autre">
          {PRO_SITUATION_AUTRE_OPTIONS.map((o) => (
            <ChoiceButton
              key={o.id}
              C={C}
              selected={false}
              onClick={() => onChoisir(o.id)}
              title={o.label}
            />
          ))}
        </div>
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell
      C={C}
      Titre={Titre}
      onRetour={onRetour}
      eyebrow="Situation"
      title="Ta situation professionnelle ?"
      hint="Ensuite on parlera logement et éventuels cumuls — pas tout d'un coup."
    >
      <div className="space-y-3" data-testid="onboarding-pro">
        {PRO_SITUATION_OPTIONS.map((o) => (
          <ChoiceButton
            key={o.id}
            C={C}
            selected={false}
            onClick={() => {
              if (o.id === "autre") setShowAutre(true);
              else onChoisir(o.id);
            }}
            title={o.label}
            body={o.body}
          />
        ))}
      </div>
    </OnboardingShell>
  );
}

/** Q5 — Cumuls (chips), remplace la grille 4 profils + checkboxes répétitives */
export function ChoixCumuls({ C, Titre, onChoisir, onRetour, answers }) {
  const chips = availableCumulChips(answers);
  const [selected, setSelected] = useState(() => {
    const init = [];
    const flags = answers?.revenueFlags || {};
    const sec = answers?.secondarySituations || [];
    for (const c of chips) {
      if (c.flag && flags[c.flag]) init.push(c.id);
      else if (c.secondary && sec.includes(c.secondary)) init.push(c.id);
    }
    return init;
  });

  const toggle = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 2)));
  };

  return (
    <OnboardingShell
      C={C}
      Titre={Titre}
      onRetour={onRetour}
      eyebrow="Cumuls"
      title="Autre situation en plus ?"
      hint="Tu peux en cocher jusqu'à deux. Passe si rien ne s'applique — on ne redispose pas les questions déjà posées."
    >
      <div className="space-y-2 mb-6" data-testid="onboarding-cumuls">
        {chips.map((c) => {
          const on = selected.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => toggle(c.id)}
              aria-pressed={on}
              className="nt-action w-full text-left px-4 py-3 rounded-2xl text-sm"
              style={{
                background: on ? C.brandSoft : C.surface,
                color: C.ink,
                border: `1px solid ${on ? C.brand : C.line}`,
              }}
            >
              <span className="font-medium">{on ? "✓ " : ""}{c.label}</span>
            </button>
          );
        })}
        {chips.length === 0 && (
          <p className="text-sm" style={{ color: C.muted }}>
            Rien d&apos;autre à ajouter pour ce profil.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onChoisir(applyCumulSelection(selected, answers))}
        className="nt-action w-full rounded-2xl py-3.5 font-medium"
        style={{ background: C.brand, color: "#fff" }}
      >
        Continuer
      </button>
      <button
        type="button"
        onClick={() => onChoisir(applyCumulSelection([], answers))}
        className="w-full text-center text-sm mt-3"
        style={{ color: C.muted }}
      >
        Aucun cumul — continuer
      </button>
    </OnboardingShell>
  );
}
