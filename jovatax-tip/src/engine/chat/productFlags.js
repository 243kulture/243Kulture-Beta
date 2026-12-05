// @ts-check
/**
 * H5 (GO 243Kulture 2026-10-15) — décision A0 écrite : rester déterministe.
 * Aucun LLM externe tant qu'un GO « H5 LLM … » + H6 DPA n'est pas accordé.
 * Ne pas activer llmEnabled / vendor egress sans GO séparé.
 */

/** Mode runtime produit (A0/H5). */
export const PRODUCT_AGENT_MODE = /** @type {const} */ ("DETERMINISTIC_ONLY");

/**
 * Flag LLM produit — hard OFF après GO H5 déterministe.
 * createAgentRuntime ignore toute tentative de forcer true.
 */
export const PRODUCT_LLM_ENABLED = false;

/** Raison audit / docs. */
export const H5_DECISION = /** @type {const} */ ({
  id: "H5",
  decision: "deterministe",
  decidedAt: "2026-10-15",
  decidedBy: "243Kulture",
  llmEnabled: false,
  mode: PRODUCT_AGENT_MODE,
  note: "Pas d'annonce agentique LLM ; H6 N/A opérationnel tant que déterministe.",
});

/**
 * @param {boolean|undefined|null} [_requested]
 * @returns {false}
 */
export function resolveLlmEnabled(_requested) {
  return PRODUCT_LLM_ENABLED;
}
