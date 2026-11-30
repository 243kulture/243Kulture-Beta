import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  BETA_NDA_VERSION,
  CGU_EFFECTIVE_DATE,
  CGU_STATUS,
  CGU_VERSION,
  fetchAllLegalAcceptanceGaps,
  PRIVACY_DOC_VERSION,
  recordBetaNdaConsent,
  recordCguConsent,
  recordPrivacyConsent,
} from "./consents.js";
import { showLegalValidationChrome, testerFacingLegalStatus } from "./legalDevChrome.js";

const C = {
  ink: "#1a1a1a",
  muted: "#6b6b6b",
  l1: "#3d3d3d",
  paper: "#f6f4ef",
  surface: "#ffffff",
  line: "#e8e4dc",
  alert: "#b42318",
};

/**
 * Bloque l'usage tant que les versions courantes CGU / Privacy / NDA ne sont pas acceptées.
 * @param {{ userId: string, children: React.ReactNode }} props
 */
export function LegalReacceptGate({ userId, children }) {
  const [gaps, setGaps] = useState(null);
  const [acceptCgu, setAcceptCgu] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [acceptNda, setAcceptNda] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!userId) return;
    fetchAllLegalAcceptanceGaps(userId)
      .then(setGaps)
      .catch(() => setGaps({ needsCgu: true, needsPrivacy: true, needsNda: true }));
  }, [userId]);

  const blocking = gaps && (gaps.needsCgu || gaps.needsPrivacy || gaps.needsNda);

  const onSubmit = async () => {
    if (!gaps) return;
    if (gaps.needsCgu && !acceptCgu) return;
    if (gaps.needsPrivacy && !acceptPrivacy) return;
    if (gaps.needsNda && !acceptNda) return;
    setBusy(true);
    setError(null);
    try {
      if (gaps.needsCgu) await recordCguConsent(userId);
      if (gaps.needsPrivacy) await recordPrivacyConsent(userId);
      if (gaps.needsNda) await recordBetaNdaConsent(userId);
      setGaps(await fetchAllLegalAcceptanceGaps(userId));
      setAcceptCgu(false);
      setAcceptPrivacy(false);
      setAcceptNda(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  };

  if (!userId || gaps === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
      </div>
    );
  }

  if (!blocking) return children;

  const canSubmit =
    (!gaps.needsCgu || acceptCgu) &&
    (!gaps.needsPrivacy || acceptPrivacy) &&
    (!gaps.needsNda || acceptNda) &&
    !busy;

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10" style={{ background: C.paper }}>
      <div className="w-full max-w-md rounded-2xl p-6" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
        <h1 className="nt-display text-xl mb-2" style={{ color: C.ink }}>Mise à jour des documents légaux</h1>
        <p className="text-xs mb-4" style={{ color: showLegalValidationChrome() ? C.alert : C.muted }}>
          {testerFacingLegalStatus(CGU_STATUS)
            ? `${testerFacingLegalStatus(CGU_STATUS)} — merci de relire et d’accepter les versions en vigueur pour continuer.`
            : "Merci de relire et d’accepter les versions en vigueur pour continuer."}
        </p>
        <ul className="text-xs space-y-2 mb-4" style={{ color: C.muted }}>
          {gaps.needsCgu && (
            <li>
              <strong style={{ color: C.l1 }}>CGU</strong> v{CGU_VERSION} (entrée en vigueur projetée : {CGU_EFFECTIVE_DATE}) —{" "}
              <a href="/legal/conditions-generales-jovatax.md" target="_blank" rel="noreferrer" className="underline">
                lire
              </a>
            </li>
          )}
          {gaps.needsPrivacy && (
            <li>
              <strong style={{ color: C.l1 }}>Politique de confidentialité</strong> v{PRIVACY_DOC_VERSION} — distincte des CGU —{" "}
              <a href="/legal/privacy-policy-jovatax.md" target="_blank" rel="noreferrer" className="underline">
                lire
              </a>
            </li>
          )}
          {gaps.needsNda && (
            <li>
              <strong style={{ color: C.l1 }}>NDA bêta privée</strong> v{BETA_NDA_VERSION} —{" "}
              <a href="/legal/accord-confidentialite-beta-jovatax.md" target="_blank" rel="noreferrer" className="underline">
                lire
              </a>
            </li>
          )}
        </ul>
        <div className="space-y-3 mb-4">
          {gaps.needsCgu && (
            <label className="flex items-start gap-2 text-xs cursor-pointer" style={{ color: C.l1 }}>
              <input type="checkbox" checked={acceptCgu} onChange={(e) => setAcceptCgu(e.target.checked)} className="mt-0.5" />
              J’accepte les conditions générales v{CGU_VERSION}
              {testerFacingLegalStatus(CGU_STATUS) ? ` (${testerFacingLegalStatus(CGU_STATUS)})` : ""}.
            </label>
          )}
          {gaps.needsPrivacy && (
            <label className="flex items-start gap-2 text-xs cursor-pointer" style={{ color: C.l1 }}>
              <input type="checkbox" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} className="mt-0.5" />
              J’accepte la politique de confidentialité v{PRIVACY_DOC_VERSION}
              {testerFacingLegalStatus(CGU_STATUS) ? ` (${testerFacingLegalStatus(CGU_STATUS)})` : ""}.
            </label>
          )}
          {gaps.needsNda && (
            <label className="flex items-start gap-2 text-xs cursor-pointer" style={{ color: C.l1 }}>
              <input type="checkbox" checked={acceptNda} onChange={(e) => setAcceptNda(e.target.checked)} className="mt-0.5" />
              J’accepte le NDA bêta privée v{BETA_NDA_VERSION}
              {testerFacingLegalStatus(CGU_STATUS) ? ` (${testerFacingLegalStatus(CGU_STATUS)})` : ""}.
            </label>
          )}
        </div>
        {error && <p className="text-xs mb-3" style={{ color: C.alert }}>{error}</p>}
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => void onSubmit()}
          className="w-full rounded-2xl py-3 font-medium text-sm"
          style={{ background: canSubmit ? C.ink : C.line, color: canSubmit ? "#fff" : C.muted }}
        >
          {busy ? "Enregistrement…" : "Confirmer et continuer"}
        </button>
      </div>
    </div>
  );
}
