// @ts-check
/**
 * Continuité session — vérifs tip + simulations 14/30/90 j.
 * Session expirée ≠ perte compte / data (données restent sur jovatax_*).
 */
import { getAuthClientOptions } from "./authStorage.js";

/**
 * Snapshot des options Auth attendues (sans toucher Dashboard).
 */
export async function inspectAuthPersistenceConfig() {
  const opts = await getAuthClientOptions();
  const auth = /** @type {Record<string, any>} */ (opts.auth || {});
  return {
    persistSession: auth.persistSession === true,
    autoRefreshToken: auth.autoRefreshToken === true,
    flowType: auth.flowType || null,
    detectSessionInUrl: auth.detectSessionInUrl,
    hasCustomStorage: !!auth.storage,
    // Dashboard JWT TTL / Site URL = HUMAN ACTIONS (non lus ici)
    dashboardJwtTtl: "HUMAN_DASHBOARD_NOT_VERIFIED",
    dashboardSiteUrl: "HUMAN_DASHBOARD_NOT_VERIFIED",
    dashboardRedirects: "HUMAN_DASHBOARD_NOT_VERIFIED",
    leakedPasswordProtection: "HUMAN_DASHBOARD_DISABLED_PER_AUDIT",
  };
}

/**
 * Simule l’état session après N jours d’inactivité.
 * @param {{ days: number, refreshValidDays?: number, storageIntact?: boolean, accountExists?: boolean, dataRowsExist?: boolean }} args
 */
export function simulateReconnectAfterDays({
  days,
  refreshValidDays = 30,
  storageIntact = true,
  accountExists = true,
  dataRowsExist = true,
}) {
  const sessionAlive = storageIntact && days <= refreshValidDays;
  return {
    days,
    sessionAlive,
    needsPasswordLogin: !sessionAlive && accountExists,
    accountIntact: accountExists,
    dataIntact: dataRowsExist && accountExists,
    // Distinction critique produit
    sessionExpiredMeansDataLoss: false,
    note:
      sessionAlive
        ? `Reconnect silencieux plausible à J+${days} si refresh encore valide.`
        : `Session locale probablement expirée à J+${days} — re-login MDP ; compte + données serveur intacts.`,
  };
}

export const RECONNECT_SCENARIOS = [
  simulateReconnectAfterDays({ days: 14, refreshValidDays: 30 }),
  simulateReconnectAfterDays({ days: 30, refreshValidDays: 30 }),
  simulateReconnectAfterDays({ days: 90, refreshValidDays: 30 }),
];
