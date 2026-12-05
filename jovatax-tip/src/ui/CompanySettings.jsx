import React, { useEffect, useMemo, useState } from "react";
import { Building2, Check, Loader2 } from "lucide-react";
import {
  applyCompanyForm,
  companyFieldsForStructure,
  emptyCompanyForm,
  entityIdentityFromForm,
  readCompanyForm,
  resolveSellerOverlay,
} from "./companySettings.js";
import { sellerPeppolReadiness, normalizePeppolSeller } from "../peppol/seller.js";

const C = {
  ink: "#1a1a1a",
  muted: "#6b6b6b",
  l1: "#3d3d3d",
  paper: "#f6f4ef",
  surface: "#ffffff",
  line: "#e8e4dc",
  brand: "#1a1a1a",
  ok: "#1f6b3a",
};

function Sheet({ open, onClose, titre, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
      <button type="button" className="absolute inset-0 bg-black/30" aria-label="Fermer" onClick={onClose} />
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl md:rounded-2xl p-5 nt-sheet"
        style={{ background: C.surface, border: `1px solid ${C.line}` }}
        data-testid="company-settings-sheet"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="nt-display text-lg" style={{ color: C.ink }}>
            {titre}
          </h2>
          <button type="button" onClick={onClose} className="text-sm underline" style={{ color: C.muted }}>
            Fermer
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   legalStructure?: string|null,
 *   independentRegime?: string|null,
 *   entityIdentity?: { name?: string|null, bce?: string|null }|null,
 *   profilFiscal?: any,
 *   displayFallback?: string,
 *   onSave: (payload: { profilFiscal: any, entityIdentity: { name: string|null, bce: string|null }, form: import("./companySettings.js").CompanyForm }) => void | Promise<void>,
 * }} props
 */
export function CompanySettings({
  open,
  onClose,
  legalStructure = null,
  independentRegime = null,
  entityIdentity = null,
  profilFiscal = null,
  displayFallback = "",
  onSave,
}) {
  const meta = useMemo(() => companyFieldsForStructure(legalStructure), [legalStructure]);
  const [form, setForm] = useState(() => emptyCompanyForm());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(/** @type {string|null} */ (null));

  useEffect(() => {
    if (!open) return;
    setForm(readCompanyForm(profilFiscal, entityIdentity));
    setMessage(null);
    setBusy(false);
  }, [open, profilFiscal, entityIdentity]);

  const readiness = useMemo(() => {
    const overlay = resolveSellerOverlay(
      applyCompanyForm(profilFiscal || {}, form, { legalStructure }),
      entityIdentityFromForm(form),
      displayFallback
    );
    const seller = normalizePeppolSeller(overlay, applyCompanyForm(profilFiscal || {}, form, { legalStructure }));
    return sellerPeppolReadiness(seller);
  }, [form, profilFiscal, legalStructure, displayFallback]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const nextProfil = applyCompanyForm(profilFiscal || {}, form, { legalStructure, source: "user" });
      const nextEntity = entityIdentityFromForm(form);
      await onSave({ profilFiscal: nextProfil, entityIdentity: nextEntity, form });
      setMessage("Enregistré — ces infos seront reprises sur tes factures.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} titre={meta.title}>
      <div className="space-y-4 text-sm" style={{ color: C.l1 }}>
        <p className="text-xs rounded-lg px-3 py-2 flex items-start gap-2" style={{ background: C.paper, color: C.muted }}>
          <Building2 size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            {meta.subtitle}
            {meta.structureLabel ? (
              <>
                {" "}
                Structure : <strong style={{ color: C.ink }}>{meta.structureLabel}</strong>
                {independentRegime === "complementaire" ? " · activité complémentaire" : null}
                {independentRegime === "principal" ? " · activité principale" : null}.
              </>
            ) : null}
          </span>
        </p>

        <p className="text-xs" style={{ color: C.muted }}>
          Aucun champ n’est obligatoire ici. Pour Peppol, BCE + adresse complète seront demandés à l’émission.
        </p>

        {meta.fields.map((field) => (
          <label key={field.key} className="block">
            <span className="text-xs font-medium" style={{ color: C.ink }}>
              {field.label}
            </span>
            {field.hint ? (
              <span className="block text-xs mt-0.5" style={{ color: C.muted }}>
                {field.hint}
              </span>
            ) : null}
            <input
              type={field.type || "text"}
              value={form[/** @type {keyof typeof form} */ (field.key)] || ""}
              onChange={(e) => setField(field.key, e.target.value)}
              placeholder={field.placeholder || ""}
              autoComplete={field.autoComplete || "off"}
              className="mt-1.5 w-full rounded-xl px-3 py-2.5 text-sm"
              style={{ background: C.paper, border: `1px solid ${C.line}`, color: C.ink }}
              data-testid={`company-field-${field.key}`}
            />
          </label>
        ))}

        <div
          className="rounded-xl px-3 py-2 text-xs"
          style={{ background: readiness.ready ? "#e8f5ee" : C.paper, color: readiness.ready ? C.ok : C.muted }}
          data-testid="company-peppol-readiness"
        >
          {readiness.ready ? (
            <span className="inline-flex items-center gap-1.5">
              <Check size={14} aria-hidden="true" /> Identité vendeur complète pour Peppol (émission toujours gated AP).
            </span>
          ) : (
            <span>
              Peppol incomplet ({readiness.missing.length} manquant
              {readiness.missing.length > 1 ? "s" : ""}) — tu peux quand même enregistrer et facturer hors Peppol.
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSave()}
          className="nt-action w-full flex items-center justify-center gap-2 rounded-2xl py-3.5 font-medium"
          style={{ background: C.brand, color: "#fff" }}
          data-testid="company-settings-save"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : null}
          Enregistrer
        </button>

        {message ? (
          <p className="text-xs rounded-lg px-3 py-2" style={{ background: C.paper, color: C.l1 }} data-testid="company-settings-message">
            {message}
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}
