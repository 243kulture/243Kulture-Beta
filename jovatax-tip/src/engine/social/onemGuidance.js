// @ts-check

/**
 * Domaine ONEM / social — séparé du calcul fiscal IPP.
 * Ne produit pas d'estimation d'impôt ; oriente vers l'organisme compétent.
 *
 * @typedef {Object} SocialGuidanceItem
 * @property {string} id
 * @property {"ONEM"|"SOCIAL"} domain
 * @property {string} title
 * @property {string} message
 * @property {"ESTIMATE"|"MISSING_INFORMATION"|"ACCOUNTANT_REQUIRED"|"RULE_CONFLICT"} status
 * @property {string[]} ruleIds
 */

/**
 * @param {{ modules: Record<string, boolean>, revenueFlags?: Record<string, boolean>, primarySituation?: string }} ctx
 * @returns {SocialGuidanceItem[]}
 */
export function buildOnemGuidance(ctx) {
  const items = [];
  if (!ctx.modules?.socialOnem) return items;

  items.push({
    id: "onem_not_fiscal",
    domain: "ONEM",
    title: "Allocations et activité : règles ONEM",
    message:
      "Les droits au chômage, le cumul avec une activité accessoire et les déclarations à l'ONEM ne sont pas calculés ici. Contacte ton syndicat, le bureau du chômage (CAPAC) ou l'ONEM pour une décision officielle.",
    status: "ACCOUNTANT_REQUIRED",
    ruleIds: ["ONEM_SEPARATION_FISCAL"],
  });

  if (ctx.revenueFlags?.complementPro || ctx.primarySituation === "chomage_activite_accessoire") {
    items.push({
      id: "onem_cumul_activite",
      domain: "ONEM",
      title: "Activité complémentaire pendant le chômage",
      message:
        "Le revenu complémentaire peut impacter tes allocations. Jovatax peut estimer l'aspect fiscal (fiches 281.x) mais pas la conformité ONEM — fais valider ton régime avant de démarrer.",
      status: "RULE_CONFLICT",
      ruleIds: ["ONEM_CUMUL_ACTIVITE", "CONFLICT_ONEM_VS_FISCAL"],
    });
  }

  if (!ctx.revenueFlags?.onemAttestation) {
    items.push({
      id: "onem_missing_attestation",
      domain: "ONEM",
      title: "Fiche 281.13",
      message: "Ajoute ta fiche fiscale des allocations (281.13) pour compléter le volet fiscal des revenus de remplacement.",
      status: "MISSING_INFORMATION",
      ruleIds: ["ONEM_DOC_281_13"],
    });
  }

  return items;
}
