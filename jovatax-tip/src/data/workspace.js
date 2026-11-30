// @ts-check
import { getSupabase, isSupabaseConfigured } from "../lib/supabase.js";
import { createProfile } from "../engine/profile.js";
import { removeAllUserFiles } from "./storage.js";
import { readBillingChoice } from "../billing/planChoice.js";

/**
 * @typedef {Object} OnboardingState
 * @property {boolean} [complete]
 * @property {string} [profilType]
 * @property {string} [sousProfil]
 * @property {number} [nombreBiens]
 */

/**
 * @param {string} userId
 * @returns {Promise<{ profile: any, invoices: any[], expenses: any[], documents: any[], plan: string, cashStart: number, demoSamples: boolean, comptable: any, onboarding: OnboardingState }>}
 */
export async function loadWorkspace(userId) {
  const sb = getSupabase();
  if (!sb) throw new Error("Supabase non configuré");

  const [profRes, invRes, expRes, docRes] = await Promise.all([
    sb.from("jovatax_profiles").select("*").eq("user_id", userId).maybeSingle(),
    sb.from("jovatax_invoices").select("id,payload").eq("user_id", userId),
    sb.from("jovatax_expenses").select("id,payload").eq("user_id", userId),
    sb.from("jovatax_documents").select("id,payload").eq("user_id", userId),
  ]);

  if (profRes.error) throw profRes.error;
  if (invRes.error) throw invRes.error;
  if (expRes.error) throw expRes.error;
  if (docRes.error) throw docRes.error;

  const row = profRes.data;
  const onboarding = row?.onboarding || {};
  const invoices = (invRes.data || []).map((r) => r.payload);
  const expenses = (expRes.data || []).map((r) => r.payload);
  const documents = (docRes.data || []).map((r) => r.payload);
  const preferences = row?.preferences && typeof row.preferences === "object" ? row.preferences : {};
  return {
    profile: row,
    invoices: invoices.filter((p) => !p?.archived),
    expenses: expenses.filter((p) => !p?.archived),
    documents: documents.filter((p) => !p?.archived),
    archivedInvoices: invoices.filter((p) => p?.archived),
    archivedExpenses: expenses.filter((p) => p?.archived),
    plan: row?.plan || "essentiel",
    cashStart: Number(row?.cash_start ?? 0),
    demoSamples: !!row?.demo_samples,
    comptable: row?.comptable ?? null,
    onboarding,
    fiscalProfile: row?.fiscal_profile && Object.keys(row.fiscal_profile).length ? row.fiscal_profile : null,
    displayName: row?.display_name || "",
    planSource: row?.plan_source || "default",
    preferences,
    clients: Array.isArray(preferences.clients) ? preferences.clients : null,
    pendingAppointment: preferences.pendingAppointment || null,
    /** Intention d'abonnement (≠ plan actif / droits). */
    billingChoice: readBillingChoice(preferences),
  };
}

/** Tables premium / assistant à purger côté owner (fallback si Edge delete-account indisponible). */
export const GDPR_OWNER_DELETE_TABLES = [
  "jovatax_delegation_actions",
  "jovatax_delegation_grants",
  "jovatax_ai_exchanges",
  "jovatax_payment_reminders",
  "jovatax_reports",
  "jovatax_assistant_messages",
  "jovatax_assistant_threads",
  "jovatax_assistant_memory",
  "jovatax_assistant_action_history",
  "jovatax_automation_runs",
  "jovatax_automation_prefs",
  "jovatax_invoices",
  "jovatax_expenses",
  "jovatax_documents",
  "jovatax_legal_consents",
  "jovatax_beta_consents",
  "jovatax_beta_members",
  "jovatax_profiles",
];

/** Supprime données métier + demande suppression (compte Auth = Edge delete-account / admin). */
export async function requestAccountDeletion(userId) {
  const sb = getSupabase();
  if (!sb) return;
  await sb.from("jovatax_privacy_requests").insert({ user_id: userId, kind: "delete_account" });
  // Owner RLS deletes. Mollie payments + subscriptions: service_role only (Edge delete-account).
  for (const t of GDPR_OWNER_DELETE_TABLES) {
    if (t === "jovatax_profiles") continue;
    await sb.from(t).delete().eq("user_id", userId);
  }
  await sb.from("jovatax_accountant_grants").delete().eq("client_user_id", userId);
  await sb.from("jovatax_accountant_grants").delete().eq("accountant_user_id", userId);
  await sb.from("jovatax_profiles").delete().eq("user_id", userId);
  await removeAllUserFiles(userId);
}

/**
 * Upsert profil métier. En mode persistance, ne pas écrire plan/plan_source :
 * le serveur (webhook Mollie / admin) est la source de vérité (anti self-upgrade).
 * @param {string} userId
 * @param {{ displayName?: string, onboarding?: OnboardingState, fiscalProfile?: any, plan?: string, planSource?: string, cashStart?: number, demoSamples?: boolean, comptable?: any, preferences?: Record<string, any>, syncPlan?: boolean }} patch
 */
export async function upsertProfile(userId, patch) {
  const sb = getSupabase();
  if (!sb) return;
  const existing = await sb
    .from("jovatax_profiles")
    .select("onboarding,fiscal_profile,plan,plan_source,cash_start,demo_samples,comptable,display_name,preferences")
    .eq("user_id", userId)
    .maybeSingle();
  const base = existing.data || {};
  const syncPlan = patch.syncPlan === true;
  const nextPrefs =
    patch.preferences !== undefined
      ? { ...(base.preferences && typeof base.preferences === "object" ? base.preferences : {}), ...patch.preferences }
      : base.preferences ?? {};
  const row = {
    user_id: userId,
    display_name: patch.displayName ?? base.display_name ?? null,
    onboarding: patch.onboarding ?? base.onboarding ?? {},
    fiscal_profile: patch.fiscalProfile ?? base.fiscal_profile ?? {},
    cash_start: patch.cashStart ?? base.cash_start ?? 0,
    demo_samples: patch.demoSamples ?? base.demo_samples ?? false,
    comptable: patch.comptable !== undefined ? patch.comptable : base.comptable,
    preferences: nextPrefs,
    updated_at: new Date().toISOString(),
  };
  // Plan payant : uniquement si syncPlan explicite (tests / admin tools) — jamais le chemin UI normal.
  if (syncPlan) {
    row.plan = patch.plan ?? base.plan ?? "essentiel";
    row.plan_source = patch.planSource ?? base.plan_source ?? "default";
  } else if (!base.plan) {
    // Première création : forcer essentiel (trigger serveur aussi)
    row.plan = "essentiel";
    row.plan_source = "default";
  }
  const { error } = await sb.from("jovatax_profiles").upsert(row, { onConflict: "user_id" });
  if (error) throw error;
}

/**
 * Sync factures upsert/diff (plus de delete-all+insert).
 * @param {string} userId
 * @param {any[]} items
 * @param {{ allowEmptyClear?: boolean, onPhase?: Function }} [opts]
 * @deprecated Prefer syncInvoices — alias conservé pour appels legacy.
 */
export async function replaceInvoices(userId, items, opts = {}) {
  const { syncInvoices } = await import("./syncEntity.js");
  return syncInvoices(userId, items, opts);
}

/** Upsert one invoice payload (CRUD sans wipe). @param {string} userId @param {any} payload */
export async function upsertInvoice(userId, payload) {
  const sb = getSupabase();
  if (!sb) return;
  const id = String(payload.id);
  const { error } = await sb.from("jovatax_invoices").upsert(
    { user_id: userId, id, payload: { ...payload, archived: !!payload.archived }, updated_at: new Date().toISOString() },
    { onConflict: "user_id,id" }
  );
  if (error) throw error;
}

/** @param {string} userId @param {string} invoiceId */
export async function archiveInvoice(userId, invoiceId) {
  const sb = getSupabase();
  if (!sb) return;
  const { data, error } = await sb
    .from("jovatax_invoices")
    .select("payload")
    .eq("user_id", userId)
    .eq("id", String(invoiceId))
    .maybeSingle();
  if (error) throw error;
  if (!data) return;
  await upsertInvoice(userId, { ...data.payload, id: invoiceId, archived: true, archivedAt: new Date().toISOString() });
}

/**
 * Sync dépenses upsert/diff (plus de delete-all+insert).
 * @param {string} userId
 * @param {any[]} items
 * @param {{ allowEmptyClear?: boolean, onPhase?: Function }} [opts]
 */
export async function replaceExpenses(userId, items, opts = {}) {
  const { syncExpenses } = await import("./syncEntity.js");
  return syncExpenses(userId, items, opts);
}

/** @param {string} userId @param {any} payload */
export async function upsertExpense(userId, payload) {
  const sb = getSupabase();
  if (!sb) return;
  const id = String(payload.id);
  const { error } = await sb.from("jovatax_expenses").upsert(
    { user_id: userId, id, payload: { ...payload, archived: !!payload.archived }, updated_at: new Date().toISOString() },
    { onConflict: "user_id,id" }
  );
  if (error) throw error;
}

/** @param {string} userId @param {string} expenseId */
export async function archiveExpense(userId, expenseId) {
  const sb = getSupabase();
  if (!sb) return;
  const { data, error } = await sb
    .from("jovatax_expenses")
    .select("payload")
    .eq("user_id", userId)
    .eq("id", String(expenseId))
    .maybeSingle();
  if (error) throw error;
  if (!data) return;
  await upsertExpense(userId, { ...data.payload, id: expenseId, archived: true, archivedAt: new Date().toISOString() });
}

/**
 * Sync documents upsert/diff (plus de delete-all+insert).
 * @param {string} userId
 * @param {any[]} items
 * @param {{ allowEmptyClear?: boolean, onPhase?: Function }} [opts]
 */
export async function replaceDocuments(userId, items, opts = {}) {
  const { syncDocuments } = await import("./syncEntity.js");
  return syncDocuments(userId, items, opts);
}

export { syncInvoices, syncExpenses, syncDocuments, resumeOfflineSync } from "./syncEntity.js";

/** @param {import("../engine/profile.js").TaxProfile | null | undefined} stored */
export function fiscalProfileFromStorage(stored, _profilType) {
  if (stored && Object.keys(stored).length) return stored;
  return createProfile({}, "onboarding");
}

export { isSupabaseConfigured };
