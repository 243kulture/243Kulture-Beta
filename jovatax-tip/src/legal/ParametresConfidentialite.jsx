import React, { useEffect, useState } from "react";
import { Download, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider.jsx";
import { deleteAccountFully } from "../data/accountDeletion.js";
import {
  BETA_NDA_VERSION,
  fetchUserConsents,
  CGU_VERSION,
  PRIVACY_DOC_VERSION,
  CGU_STATUS,
  PRIVACY_CONTACT_PLACEHOLDER,
  recordBetaNdaConsent,
  revokeBetaNdaConsent,
} from "./consents.js";
import { buildPrivacyExport, downloadPrivacyExportJson } from "./privacyExport.js";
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

function Sheet({ open, onClose, titre, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <button type="button" className="absolute inset-0 bg-black/30" aria-label="Fermer" onClick={onClose} />
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl md:rounded-2xl p-5 nt-sheet"
        style={{ background: C.surface, border: `1px solid ${C.line}` }}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="nt-display text-lg" style={{ color: C.ink }}>{titre}</h2>
          <button type="button" onClick={onClose} className="text-sm underline" style={{ color: C.muted }}>
            Fermer
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ParametresConfidentialite({ open, onClose, userId, userEmail, onDeleted }) {
  const { persistence } = useAuth();
  const [policyText, setPolicyText] = useState("");
  const [policyError, setPolicyError] = useState(null);
  const [consents, setConsents] = useState({ legal: [], beta: [] });
  const [busy, setBusy] = useState(null);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!open) return;
    setPolicyError(null);
    fetch("/legal/privacy-policy-jovatax.md")
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setPolicyText)
      .catch((e) => setPolicyError(e.message));
  }, [open]);

  useEffect(() => {
    if (!open || !persistence || !userId) return;
    fetchUserConsents(userId)
      .then(setConsents)
      .catch(() => setConsents({ legal: [], beta: [] }));
  }, [open, persistence, userId]);

  const activeBetaNda = consents.beta.find(
    (r) => r.consent_type === "private_beta_nda" && r.version === BETA_NDA_VERSION && !r.revoked_at
  );

  const onExport = async () => {
    if (!userId) return;
    setBusy("export");
    setMessage(null);
    try {
      const payload = await buildPrivacyExport(userId, { email: userEmail });
      downloadPrivacyExportJson(payload);
      setMessage("Export téléchargé (JSON).");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Export impossible");
    } finally {
      setBusy(null);
    }
  };

  const onDelete = async () => {
    if (!userId || !window.confirm("Supprimer définitivement ton compte et tes données Jovatax ? Cette action est irréversible.")) {
      return;
    }
    setBusy("delete");
    setMessage(null);
    try {
      const r = await deleteAccountFully(userId);
      if (r.mode === "partial") setMessage(r.reason);
      onDeleted?.(r);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Suppression échouée");
      setBusy(null);
    }
  };

  const toggleBetaNda = async () => {
    if (!userId) return;
    setBusy("nda");
    try {
      if (activeBetaNda) await revokeBetaNdaConsent(userId);
      else await recordBetaNdaConsent(userId);
      const next = await fetchUserConsents(userId);
      setConsents(next);
      setMessage(activeBetaNda ? "Engagement NDA bêta marqué comme révoqué (trace conservée)." : "NDA bêta privée enregistré.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Mise à jour NDA impossible");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} titre="Paramètres — Confidentialité">
      <div className="space-y-5 text-sm" style={{ color: C.l1 }}>
        <p
          className="text-xs rounded-lg px-3 py-2"
          style={{ background: C.paper, color: showLegalValidationChrome() ? C.alert : C.muted }}
        >
          {testerFacingLegalStatus(CGU_STATUS)
            ? `${testerFacingLegalStatus(CGU_STATUS)} — CGU v${CGU_VERSION} · Privacy v${PRIVACY_DOC_VERSION} · NDA ${BETA_NDA_VERSION} (documents distincts).`
            : `CGU v${CGU_VERSION} · Confidentialité v${PRIVACY_DOC_VERSION} · NDA bêta ${BETA_NDA_VERSION}.`}
        </p>

        <section>
          <h3 className="font-medium mb-2" style={{ color: C.ink }}>Conditions générales (CGU)</h3>
          <p className="text-xs mb-2" style={{ color: C.muted }}>
            Document contractuel distinct de la politique de confidentialité — v{CGU_VERSION}, date projetée dans le texte.
          </p>
          <a
            href="/legal/conditions-generales-jovatax.md"
            target="_blank"
            rel="noreferrer"
            className="text-xs underline underline-offset-2"
            style={{ color: C.ink }}
          >
            Ouvrir les CGU
          </a>
        </section>

        <section>
          <h3 className="font-medium mb-2 flex items-center gap-2" style={{ color: C.ink }}>
            <ShieldCheck size={16} /> Politique de confidentialité
          </h3>
          {policyError && (
            <p className="text-xs" style={{ color: C.alert }}>
              Impossible de charger le texte ({policyError}). Voir aussi le dépôt documentation.
            </p>
          )}
          <div
            className="max-h-48 overflow-y-auto rounded-xl px-3 py-2 text-xs whitespace-pre-wrap"
            style={{ background: C.paper, border: `1px solid ${C.line}` }}
          >
            {policyText || "Chargement…"}
          </div>
        </section>

        {persistence && userId && (
          <>
            <section>
              <h3 className="font-medium mb-2" style={{ color: C.ink }}>Consentements enregistrés</h3>
              <ul className="text-xs space-y-1" style={{ color: C.muted }}>
                {consents.legal.length === 0 && <li>Aucun consentement légal en base (inscription récente ou hors-ligne).</li>}
                {consents.legal.map((c) => (
                  <li key={`${c.doc_type}-${c.version}`}>
                    {c.doc_type} — v{c.version} — {c.accepted_at}
                  </li>
                ))}
                {consents.beta.map((c) => (
                  <li key={`${c.consent_type}-${c.version}`}>
                    {c.consent_type} — v{c.version}
                    {c.revoked_at ? ` — révoqué ${c.revoked_at}` : " — actif"}
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h3 className="font-medium mb-2" style={{ color: C.ink }}>Bêta privée — NDA</h3>
              <p className="text-xs mb-2" style={{ color: C.muted }}>
                {showLegalValidationChrome()
                  ? "Texte NDA définitif À VALIDER JURIDIQUEMENT. La case à l’inscription ou le bouton ci-dessous enregistrent la version technique uniquement."
                  : "L’acceptation du NDA bêta est enregistrée pour ton compte. Tu peux la révoquer ci-dessous (une trace reste conservée)."}
              </p>
              <button
                type="button"
                disabled={busy === "nda"}
                onClick={toggleBetaNda}
                className="text-xs underline underline-offset-2"
                style={{ color: C.ink }}
              >
                {activeBetaNda ? "Révoquer l’acceptation NDA (trace)" : "Accepter / ré-enregistrer le NDA bêta"}
              </button>
            </section>

            <section>
              <h3 className="font-medium mb-2" style={{ color: C.ink }}>Vos droits</h3>
              <ul className="text-xs space-y-2" style={{ color: C.muted }}>
                <li>
                  <strong style={{ color: C.l1 }}>Accès / portabilité :</strong> téléchargez une copie de vos données.
                </li>
                <li>
                  <strong style={{ color: C.l1 }}>Rectification :</strong> modifiez vos factures, dépenses et profil dans l’app.
                </li>
                <li>
                  <strong style={{ color: C.l1 }}>Effacement :</strong> suppression du compte ci-dessous (sous réserve d’obligations légales — voir politique).
                </li>
                <li>
                  <strong style={{ color: C.l1 }}>Limitation / opposition :</strong> contactez le responsable
                  {showLegalValidationChrome()
                    ? ` — ${PRIVACY_CONTACT_PLACEHOLDER}`
                    : " via les mentions légales / support bêta."}
                </li>
              </ul>
              <button
                type="button"
                disabled={busy === "export"}
                onClick={onExport}
                className="mt-2 flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium"
                style={{ background: C.ink, color: "#fff" }}
              >
                {busy === "export" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                Télécharger mes données (JSON)
              </button>
            </section>

            <section>
              <h3 className="font-medium mb-2" style={{ color: C.ink }}>Supprimer mon compte</h3>
              <p className="text-xs mb-2" style={{ color: C.muted }}>
                Efface les données Jovatax et le compte d’authentification lorsque la suppression serveur est configurée.
              </p>
              <button
                type="button"
                disabled={busy === "delete"}
                onClick={onDelete}
                className="flex items-center gap-2 text-sm underline underline-offset-2"
                style={{ color: C.alert }}
              >
                {busy === "delete" ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                Supprimer définitivement mon compte
              </button>
            </section>
          </>
        )}

        {!persistence && (
          <p className="text-xs" style={{ color: C.muted }}>
            Mode hors-ligne : aucune donnée n’est stockée en ligne ; les droits RGPD en ligne s’appliquent après activation de Supabase.
          </p>
        )}

        {message && (
          <p className="text-xs rounded-lg px-3 py-2" style={{ background: C.paper, color: C.l1 }}>
            {message}
          </p>
        )}
      </div>
    </Sheet>
  );
}
