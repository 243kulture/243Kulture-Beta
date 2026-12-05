// @ts-check
import { loadWorkspace } from "../data/workspace.js";
import { loadAssistantMemory, loadOrCreateThread } from "../data/assistantStore.js";
import { MEMORY_DISCLAIMER } from "../engine/chat/assistantMemory.js";
import { fetchUserConsents, CGU_VERSION, PRIVACY_DOC_VERSION, BETA_NDA_VERSION } from "./consents.js";

/**
 * Assemble un export portabilité (JSON) — sans secrets Auth.
 * @param {string} userId
 * @param {{ email?: string|null }} [identity]
 */
export async function buildPrivacyExport(userId, identity = {}) {
  const workspace = await loadWorkspace(userId);
  const consents = await fetchUserConsents(userId);
  let assistantMemory = null;
  let assistantThread = null;
  try {
    assistantMemory = await loadAssistantMemory(userId);
  } catch {
    assistantMemory = null;
  }
  try {
    assistantThread = await loadOrCreateThread(userId);
  } catch {
    assistantThread = null;
  }
  return {
    exportedAt: new Date().toISOString(),
    schema: "jovatax-privacy-export-2",
    cguVersion: CGU_VERSION,
    privacyDocVersion: PRIVACY_DOC_VERSION,
    betaNdaVersion: BETA_NDA_VERSION,
    disclaimer:
      "Export technique — ne constitue pas un conseil juridique. Éléments marqués À VALIDER JURIDIQUEMENT dans la politique de confidentialité.",
    subject: {
      userId,
      email: identity.email ?? null,
    },
    consents,
    workspace: {
      displayName: workspace.displayName,
      plan: workspace.plan,
      planSource: workspace.planSource,
      cashStart: workspace.cashStart,
      demoSamples: workspace.demoSamples,
      onboarding: workspace.onboarding,
      comptable: workspace.comptable,
      fiscalProfile: workspace.fiscalProfile,
      invoices: workspace.invoices,
      expenses: workspace.expenses,
      documents: workspace.documents,
    },
    assistant: {
      disclaimer: MEMORY_DISCLAIMER,
      memory: assistantMemory
        ? {
            preferences: assistantMemory.preferences,
            confirmedFacts: assistantMemory.confirmedFacts,
            decisions: assistantMemory.decisions,
            workState: assistantMemory.workState,
            updatedAt: assistantMemory.updatedAt,
          }
        : null,
      thread: assistantThread
        ? {
            threadId: assistantThread.threadId,
            messageCount: assistantThread.messages?.length || 0,
            messages: (assistantThread.messages || []).map((m) => ({
              role: m.role,
              content: m.content,
              createdAt: m.created_at,
            })),
          }
        : null,
    },
  };
}

/** @param {object} payload */
export function downloadPrivacyExportJson(payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `jovatax-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
