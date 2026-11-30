// @ts-check

/** Capacités PRIVATE BETA V0.1 — 10 testeurs externes + 1 admin distinct. */
export const BETA_MAX_EXTERNAL_TESTERS = 10;
export const BETA_MAX_ADMINS = 1;
export const BETA_TOTAL_CAPACITY = BETA_MAX_EXTERNAL_TESTERS + BETA_MAX_ADMINS;

/** @typedef {"INVITED"|"ACTIVE"|"DISABLED"} BetaInviteStatus */
/** @typedef {"admin"|"tester"} BetaInviteRole */

export const BETA_INVITE_STATUSES = /** @type {const} */ (["INVITED", "ACTIVE", "DISABLED"]);
export const BETA_INVITE_ROLES = /** @type {const} */ (["admin", "tester"]);

/**
 * Statut dérivé (compat colonnes historiques + status explicite).
 * @param {{ status?: string|null, revoked_at?: string|null, redeemed_by?: string|null }} invite
 * @returns {BetaInviteStatus}
 */
export function deriveInviteStatus(invite) {
  if (!invite) return "DISABLED";
  if (invite.status === "DISABLED" || invite.revoked_at) return "DISABLED";
  if (invite.status === "ACTIVE" || invite.redeemed_by) return "ACTIVE";
  if (invite.status === "INVITED") return "INVITED";
  return "INVITED";
}

/**
 * @param {Array<{ role?: string, status?: string, revoked_at?: string|null, redeemed_by?: string|null }>} invitations
 */
export function countBetaSlots(invitations) {
  const list = Array.isArray(invitations) ? invitations : [];
  let testersUsed = 0;
  let adminsUsed = 0;
  for (const inv of list) {
    const status = deriveInviteStatus(inv);
    if (status === "DISABLED") continue;
    const role = inv.role === "admin" ? "admin" : "tester";
    if (role === "admin") adminsUsed += 1;
    else testersUsed += 1;
  }
  return {
    maxTesters: BETA_MAX_EXTERNAL_TESTERS,
    maxAdmins: BETA_MAX_ADMINS,
    testersUsed,
    adminsUsed,
    testersRemaining: Math.max(BETA_MAX_EXTERNAL_TESTERS - testersUsed, 0),
    adminsRemaining: Math.max(BETA_MAX_ADMINS - adminsUsed, 0),
    externalCapacity: BETA_MAX_EXTERNAL_TESTERS,
    totalCapacity: BETA_TOTAL_CAPACITY,
  };
}

/**
 * @param {"admin"|"tester"} role
 * @param {ReturnType<typeof countBetaSlots>} counts
 */
export function canAllocateBetaSlot(role, counts) {
  if (role === "admin") return (counts?.adminsRemaining ?? 0) > 0;
  if (role === "tester") return (counts?.testersRemaining ?? 0) > 0;
  return false;
}

/**
 * Simulation locale sans PII réelle (ADMIN + TESTER_01..10).
 * Les e-mails sont des placeholders `.invalid` — jamais de vraies données perso.
 */
export function buildLocalBetaRoster() {
  /** @type {{ id: string, label: string, role: BetaInviteRole, email: string, status: BetaInviteStatus }[]} */
  const roster = [
    {
      id: "ADMIN",
      label: "ADMIN",
      role: "admin",
      email: "admin@jovatax.beta.invalid",
      status: "INVITED",
    },
  ];
  for (let i = 1; i <= BETA_MAX_EXTERNAL_TESTERS; i += 1) {
    const n = String(i).padStart(2, "0");
    roster.push({
      id: `TESTER_${n}`,
      label: `TESTER_${n}`,
      role: "tester",
      email: `tester${n}@jovatax.beta.invalid`,
      status: "INVITED",
    });
  }
  return roster;
}
