// @ts-check

/** @typedef {"REAL"|"PARTIAL"|"A_VENIR"} CoverageLevel */

/**
 * 13 situations fiscales cibles (mission produit).
 * `coverage` = honnêteté produit/moteur au 2026-10-01 — pas une certification juridique.
 */
export const FISCAL_SITUATIONS = [
  { id: "particulier", label: "Particulier (sans revenu professionnel)", coverage: "PARTIAL", ippTypes: ["particulier"], notes: "Onboarding dédié ; synthèse IPP légère via TaxEngine (pas de moteur IPP particulier séparé)." },
  { id: "salarie", label: "Salarié", coverage: "PARTIAL", ippTypes: ["salarie"], notes: "IPP salarié (forfait, frais réels, déplacements) ; pas de paie employeur intégrée." },
  { id: "independant", label: "Indépendant / profession libérale", coverage: "REAL", ippTypes: ["independant", "profession_liberale"], notes: "TaxEngine + TVA + compta + dashboard complet." },
  { id: "dirigeant", label: "Dirigeant de société", coverage: "PARTIAL", ippTypes: ["dirigeant"], notes: "Règles KB dirigeant ; UI et profil pas encore dédiés." },
  { id: "immobilier", label: "Propriétaire / revenus immobiliers", coverage: "PARTIAL", ippTypes: ["salarie", "independant"], notes: "Onboarding biens en location ; moteur IPP immo partiel (conseils bail meublé)." },
  { id: "chomage_remplacement", label: "Demandeur d'emploi", coverage: "PARTIAL", ippTypes: ["remplacement"], notes: "IPP type remplacement ; ONEM séparé (guidance)." },
  { id: "chomage_activite_accessoire", label: "Demandeur d'emploi + activité accessoire", coverage: "PARTIAL", ippTypes: ["remplacement", "independant"], notes: "UI demandeur d'emploi + complément ; conflit fiscal/social signalé." },
  { id: "etudiant", label: "Étudiant", coverage: "PARTIAL", ippTypes: ["salarie"], notes: "Mappé provisoirement salarié ; job étudiant / exonérations À VENIR." },
  {
    id: "retraite",
    label: "Pensionné",
    coverage: "PARTIAL",
    ippTypes: ["remplacement"],
    notes:
      "Corpus SPF Cadre V + mypension pointeur (engine-only). Gaps : barème réduction pension non chiffré pages SPF ; conventions pays hors app ; INR ; mypension live. Honesty MISSING / ACCOUNTANT_REQUIRED — pas REAL.",
    gaps: [
      "GAP_PENSION_REDUCTION_BAREME",
      "GAP_PENSION_FOREIGN_CONVENTION",
      "GAP_MYPENSION_LIVE",
      "GAP_PENSION_INR",
    ],
  },
  { id: "mixte", label: "Situations mixtes", coverage: "PARTIAL", ippTypes: ["salarie", "independant", "dirigeant", "remplacement"], notes: "Flags revenus multiples ; une seule estimation principale." },
  { id: "mobilier_investissements", label: "Revenus mobiliers / investissements", coverage: "PARTIAL", ippTypes: ["salarie", "independant"], notes: "IPP mobilier (dividendes) si données fournies ; pas de courtage connecté." },
  { id: "divers_collaboratif", label: "Revenus divers / économie collaborative", coverage: "A_VENIR", ippTypes: [], notes: "Plateformes, PLATS — catalogue règles À VENIR." },
  {
    id: "revenus_etrangers",
    label: "Revenus étrangers",
    coverage: "PARTIAL",
    ippTypes: [],
    notes:
      "Corpus SPF foreign + live/work UE + RC étranger (engine-only). Gaps : mapping convention exhaustif ; crédit d'impôt 276 ; TOB taux ; dépôt PCC/Tax-on-web/DivTax/Biztax BLOCKED. Honesty MISSING / ACCOUNTANT_REQUIRED — pas REAL.",
    gaps: [
      "GAP_FOREIGN_CONVENTION_MAP",
      "GAP_FOREIGN_CREDIT_IMPOT",
      "GAP_TOB_RATES",
      "GAP_PCC_FILING",
      "GAP_BIZTAX_FILING",
    ],
  },
];

/** @param {string} id */
export function situationById(id) {
  return FISCAL_SITUATIONS.find((s) => s.id === id);
}
