// @ts-check
/**
 * Rôles produit Espace Cabinet — indépendants des paliers commerciaux.
 * Réutilise beta_members (ops) + accountant_grants (ACL) — pas de duplication.
 *
 * SUPER_ADMIN  ← jovatax_beta_members.role = admin
 * ACCOUNTANT   ← grant actif (accountant_user_id) — ≠ plan Free…Enterprise
 * CLIENT       ← propriétaire de dossier (auth user)
 * FUTURE_ACCOUNTANT_TEAM ← réservé (P1+ équipes cabinet) — jamais auto-attribué en P0
 */

/** @typedef {"SUPER_ADMIN"|"ACCOUNTANT"|"CLIENT"|"FUTURE_ACCOUNTANT_TEAM"} CabinetRole */

export const CABINET_ROLES = /** @type {const} */ ([
  "SUPER_ADMIN",
  "ACCOUNTANT",
  "CLIENT",
  "FUTURE_ACCOUNTANT_TEAM",
]);

/**
 * Mapping ops bêta → rôle produit. Ne confond pas tester avec CLIENT métier.
 * @param {"admin"|"tester"|string|null|undefined} betaRole
 * @returns {CabinetRole | null}
 */
export function mapBetaRoleToCabinet(betaRole) {
  if (betaRole === "admin") return "SUPER_ADMIN";
  return null;
}

/**
 * ACCOUNTANT ≠ abonnement. Un plan Pro+ ouvre seulement la capacité d'invite côté client.
 * @param {{ activeAccountantGrants?: number|null, plan?: string|null }} input
 */
export function isAccountantRole(input) {
  return (input?.activeAccountantGrants || 0) > 0;
}

/**
 * Résout les rôles actifs pour un utilisateur authentifié.
 * Un user peut cumuler CLIENT + ACCOUNTANT (cabinet qui a aussi son propre dossier).
 * FUTURE_ACCOUNTANT_TEAM n'est jamais résolu en P0 (stub réservé).
 *
 * @param {{
 *   authenticated?: boolean,
 *   betaRole?: "admin"|"tester"|string|null,
 *   activeAccountantGrants?: number,
 *   ownsClientDossier?: boolean,
 *   teamMemberships?: number,
 * }} input
 * @returns {CabinetRole[]}
 */
export function resolveCabinetRoles(input = {}) {
  if (!input.authenticated) return [];
  /** @type {CabinetRole[]} */
  const roles = [];
  const fromBeta = mapBetaRoleToCabinet(input.betaRole);
  if (fromBeta) roles.push(fromBeta);
  if (isAccountantRole({ activeAccountantGrants: input.activeAccountantGrants, plan: null })) {
    roles.push("ACCOUNTANT");
  }
  // FUTURE_ACCOUNTANT_TEAM: reserved — only if explicit team memberships (P1+)
  if ((input.teamMemberships || 0) > 0) {
    roles.push("FUTURE_ACCOUNTANT_TEAM");
  }
  // CLIENT is the default product role for any signed-in owner
  if (input.ownsClientDossier !== false) {
    roles.push("CLIENT");
  }
  return roles;
}

/**
 * @param {CabinetRole[]} roles
 * @param {CabinetRole} role
 */
export function hasCabinetRole(roles, role) {
  return Array.isArray(roles) && roles.includes(role);
}

/**
 * Accès dashboard Cabinet (Mes clients) — ACCOUNTANT ou SUPER_ADMIN.
 * @param {CabinetRole[]} roles
 */
export function canAccessCabinetDashboard(roles) {
  return hasCabinetRole(roles, "ACCOUNTANT") || hasCabinetRole(roles, "SUPER_ADMIN");
}

/**
 * Libellés UX (hide-grey : pas de codes bruts côté testeurs).
 * @param {CabinetRole} role
 * @param {{ showInternal?: boolean }} [opts]
 */
export function cabinetRoleLabel(role, opts = {}) {
  if (opts.showInternal) return role;
  switch (role) {
    case "SUPER_ADMIN":
      return "Administration";
    case "ACCOUNTANT":
      return "Comptable";
    case "CLIENT":
      return "Client";
    case "FUTURE_ACCOUNTANT_TEAM":
      return "Équipe cabinet";
    default:
      return "Utilisateur";
  }
}

/**
 * Pure: commercial plan never implies ACCOUNTANT.
 * @param {string | null | undefined} plan
 */
export function planImpliesAccountant(_plan) {
  return false;
}
