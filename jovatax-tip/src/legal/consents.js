// @ts-check
import { getSupabase } from "../lib/supabase.js";
import { BETA_NDA_VERSION, CGU_VERSION, PRIVACY_DOC_VERSION } from "./legalVersions.js";

export {
  BETA_NDA_VERSION,
  CGU_EFFECTIVE_DATE,
  CGU_STATUS,
  CGU_VERSION,
  PRIVACY_DOC_VERSION,
} from "./legalVersions.js";

/** @deprecated Utiliser CGU_VERSION / PRIVACY_DOC_VERSION */
export const LEGAL_DOC_VERSION = PRIVACY_DOC_VERSION;

/** Contact vie privée affiché dans l'app — À VALIDER JURIDIQUEMENT. */
export const PRIVACY_CONTACT_PLACEHOLDER =
  "À VALIDER JURIDIQUEMENT — publier une adresse e-mail ou un formulaire dédié (ex. privacy@…).";

/**
 * @param {Array<{ doc_type: string, version: string }>} legalRows
 */
export function legalAcceptanceGaps(legalRows) {
  const has = (type, ver) => legalRows.some((r) => r.doc_type === type && r.version === ver);
  return {
    needsCgu: !has("cgu", CGU_VERSION),
    needsPrivacy: !has("privacy", PRIVACY_DOC_VERSION),
  };
}

/**
 * @param {Array<{ consent_type: string, version: string, revoked_at?: string|null }>} betaRows
 */
export function betaNdaAcceptanceGap(betaRows) {
  const ok = betaRows.some(
    (r) => r.consent_type === "private_beta_nda" && r.version === BETA_NDA_VERSION && !r.revoked_at
  );
  return { needsNda: !ok };
}

/**
 * @param {Array<{ doc_type: string, version: string }>} legalRows
 * @param {Array<{ consent_type: string, version: string, revoked_at?: string|null }>} betaRows
 */
export function fullLegalAcceptanceGaps(legalRows, betaRows) {
  return { ...legalAcceptanceGaps(legalRows), ...betaNdaAcceptanceGap(betaRows) };
}

/**
 * @param {string} userId
 * @returns {Promise<{ needsCgu: boolean, needsPrivacy: boolean }>}
 */
export async function fetchLegalAcceptanceGaps(userId) {
  const { legal } = await fetchUserConsents(userId);
  return legalAcceptanceGaps(legal);
}

/**
 * @param {string} userId
 * @returns {Promise<{ needsCgu: boolean, needsPrivacy: boolean, needsNda: boolean }>}
 */
export async function fetchAllLegalAcceptanceGaps(userId) {
  const { legal, beta } = await fetchUserConsents(userId);
  return fullLegalAcceptanceGaps(legal, beta);
}

/** @param {string} userId */
export async function recordCguConsent(userId) {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from("jovatax_legal_consents").upsert({
    user_id: userId,
    doc_type: "cgu",
    version: CGU_VERSION,
    accepted_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** @param {string} userId */
export async function recordPrivacyConsent(userId) {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from("jovatax_legal_consents").upsert({
    user_id: userId,
    doc_type: "privacy",
    version: PRIVACY_DOC_VERSION,
    accepted_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** @param {string} userId */
export async function recordSignupConsents(userId) {
  await Promise.all([recordCguConsent(userId), recordPrivacyConsent(userId)]);
}

/** @param {string} userId */
export async function recordBetaNdaConsent(userId) {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb.from("jovatax_beta_consents").upsert({
    user_id: userId,
    consent_type: "private_beta_nda",
    version: BETA_NDA_VERSION,
    revoked_at: null,
    accepted_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/** @param {string} userId */
export async function revokeBetaNdaConsent(userId) {
  const sb = getSupabase();
  if (!sb) return;
  const { error } = await sb
    .from("jovatax_beta_consents")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("consent_type", "private_beta_nda")
    .eq("version", BETA_NDA_VERSION)
    .is("revoked_at", null);
  if (error) throw error;
}

/**
 * @param {string} userId
 * @returns {Promise<{ legal: any[], beta: any[] }>}
 */
export async function fetchUserConsents(userId) {
  const sb = getSupabase();
  if (!sb) return { legal: [], beta: [] };
  const [legalRes, betaRes] = await Promise.all([
    sb.from("jovatax_legal_consents").select("doc_type,version,accepted_at").eq("user_id", userId),
    sb.from("jovatax_beta_consents").select("consent_type,version,accepted_at,revoked_at").eq("user_id", userId),
  ]);
  if (legalRes.error) throw legalRes.error;
  if (betaRes.error) throw betaRes.error;
  return { legal: legalRes.data || [], beta: betaRes.data || [] };
}
