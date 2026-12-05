import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { fetchBetaMember, fetchBetaSlotCounts, isBetaInviteRequired, redeemBetaInvitation } from "./betaInvite.js";
import { BETA_MAX_EXTERNAL_TESTERS, BETA_TOTAL_CAPACITY } from "./betaSlots.js";

const C = {
  ink: "#1a1a1a",
  muted: "#6b6b6b",
  l1: "#3d3d3d",
  paper: "#f6f4ef",
  surface: "#ffffff",
  line: "#e8e4dc",
  alert: "#b42318",
};

const INVITE_ERRORS = {
  NOT_FOUND: "Code d’invitation invalide.",
  REVOKED: "Cette invitation a été désactivée.",
  DISABLED: "Cette invitation a été désactivée.",
  ALREADY_USED: "Cette invitation a déjà été utilisée.",
  EXPIRED: "Cette invitation a expiré.",
  EMAIL_MISMATCH: "Ce code ne correspond pas à l’adresse e-mail du compte.",
  ALREADY_MEMBER: "Tu es déjà membre de la bêta.",
  SLOTS_FULL: "Plus de place disponible pour la bêta privée.",
};

/**
 * Bloque l’usage si la bêta est sur invitation et que le compte n’est pas membre.
 * @param {{ userId: string, children: React.ReactNode }} props
 */
export function BetaInviteGate({ userId, children }) {
  const [member, setMember] = useState(/** @type {null|false|{userId:string,role:string}} */ (null));
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string|null} */ (null));
  const [slots, setSlots] = useState(/** @type {any} */ (null));

  const required = isBetaInviteRequired();

  useEffect(() => {
    if (!userId || !required) {
      setMember({ userId: userId || "", role: "tester" });
      return;
    }
    fetchBetaMember(userId)
      .then((m) => setMember(m || false))
      .catch(() => setMember(false));
    fetchBetaSlotCounts()
      .then(setSlots)
      .catch(() => setSlots(null));
  }, [userId, required]);

  const onRedeem = async () => {
    if (!token.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await redeemBetaInvitation(token, userId);
      const m = await fetchBetaMember(userId);
      setMember(m || { userId, role: "tester" });
      setToken("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const code = Object.keys(INVITE_ERRORS).find((k) => msg.includes(k));
      setError(code ? INVITE_ERRORS[code] : msg || "Activation impossible");
    } finally {
      setBusy(false);
    }
  };

  if (!required) return children;
  if (!userId || member === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 size={28} className="animate-spin" style={{ color: C.ink }} />
      </div>
    );
  }
  if (member) return children;

  const remaining = slots?.testersRemaining;
  const slotHint =
    typeof remaining === "number"
      ? `${remaining} place${remaining === 1 ? "" : "s"} testeur restante${remaining === 1 ? "" : "s"} sur ${BETA_MAX_EXTERNAL_TESTERS} (capacité totale ${BETA_TOTAL_CAPACITY} avec 1 admin).`
      : `Bêta privée limitée à ${BETA_MAX_EXTERNAL_TESTERS} testeurs externes + 1 admin.`;

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-10" style={{ background: C.paper }}>
      <div className="w-full max-w-md rounded-2xl p-6" style={{ background: C.surface, border: `1px solid ${C.line}` }}>
        <h1 className="nt-display text-xl mb-2" style={{ color: C.ink }}>Bêta privée sur invitation</h1>
        <p className="text-xs mb-2" style={{ color: C.muted }}>
          L’inscription publique est fermée. Saisis le code reçu par e-mail pour activer ton accès (lié à ton adresse de compte).
        </p>
        <p className="text-xs mb-4" style={{ color: C.muted }} data-testid="beta-slot-counter">
          {slotHint}
        </p>
        <input
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Code d’invitation"
          className="w-full rounded-xl px-4 py-3 text-sm mb-3"
          style={{ border: `1px solid ${C.line}`, background: C.paper }}
          autoComplete="off"
        />
        {error && <p className="text-xs mb-3" style={{ color: C.alert }}>{error}</p>}
        <button
          type="button"
          disabled={!token.trim() || busy}
          onClick={() => void onRedeem()}
          className="w-full rounded-2xl py-3 font-medium text-sm"
          style={{
            background: token.trim() && !busy ? C.ink : C.line,
            color: token.trim() && !busy ? "#fff" : C.muted,
          }}
        >
          {busy ? "Vérification…" : "Activer mon accès"}
        </button>
      </div>
    </div>
  );
}
