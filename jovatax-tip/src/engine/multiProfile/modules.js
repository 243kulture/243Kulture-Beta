// @ts-check

/** Modules fiscaux activables (sans dupliquer les moteurs). */
export const FISCAL_MODULES = {
  ippCore: "Barème IPP / quotient familial",
  ippSalarie: "Frais professionnels salarié",
  ippRemplacement: "Revenus de remplacement (fiscal)",
  ippImmobilier: "Revenus immobiliers",
  ippMobilier: "Revenus mobiliers",
  selfEmployedTax: "Impôt + cotisations indépendant",
  vat: "TVA périodique",
  accounting: "Compta charges / factures",
  socialOnem: "Allocations chômage / ONEM (hors impôt)",
  foreignIncome: "Revenus étrangers",
  collaborative: "Économie collaborative",
};

/**
 * @typedef {Object} OnboardingFiscal
 * @property {string} [profilType]
 * @property {string} [sousProfil]
 * @property {number} [nombreBiens]
 * @property {string} [primarySituation]
 * @property {Record<string, boolean>} [revenueFlags]
 */

const SOUS_PROFIL_SITUATION = {
  ouvrier: "salarie",
  asbl: "salarie",
  /** Demandeur d’emploi — complément pro via revenueFlags.complementPro */
  chomeur: "chomage_remplacement",
  demandeur_emploi: "chomage_remplacement",
  etudiant: "etudiant",
  retraite: "retraite",
  pensionne: "retraite",
};

/**
 * Déduit les modules actifs — progressif, sans tout demander à l'inscription.
 * @param {{ onboarding?: OnboardingFiscal, taxpayerType?: string, nombreBiens?: number }} input
 */
export function resolveActiveModules(input) {
  const ob = input.onboarding || {};
  const flags = ob.revenueFlags || {};
  const primary =
    ob.primarySituation ||
    (ob.profilType === "independant" ? "independant" : SOUS_PROFIL_SITUATION[ob.sousProfil || ""] || "salarie");
  const biens = input.nombreBiens ?? ob.nombreBiens ?? 0;
  const type = input.taxpayerType;

  const modules = {
    ippCore: true,
    ippSalarie: false,
    ippRemplacement: false,
    ippImmobilier: false,
    ippMobilier: false,
    selfEmployedTax: false,
    vat: false,
    accounting: false,
    socialOnem: false,
    foreignIncome: false,
    collaborative: false,
  };

  if (primary === "independant" || type === "independant" || type === "profession_liberale") {
    modules.selfEmployedTax = true;
    modules.vat = true;
    modules.accounting = true;
    modules.ippSalarie = false;
  }
  if (primary === "particulier") {
    modules.ippSalarie = false;
    modules.selfEmployedTax = false;
    modules.vat = false;
    modules.accounting = false;
  }
  if (primary === "salarie" || type === "salarie" || primary === "etudiant") {
    modules.ippSalarie = true;
  }
  if (primary === "dirigeant" || type === "dirigeant") {
    modules.ippSalarie = true;
    modules.selfEmployedTax = false;
  }
  if (primary === "retraite" || type === "pensionne") {
    modules.ippRemplacement = true;
  }
  if (primary === "chomage_remplacement" || primary === "chomage_activite_accessoire" || type === "remplacement") {
    modules.ippRemplacement = true;
    modules.socialOnem = true;
  }
  // Complément pro / accessoire indépendant (mixte salarié, demandeur d’emploi, etc.)
  if (primary === "chomage_activite_accessoire" || flags.complementPro) {
    if (primary === "chomage_remplacement" || primary === "chomage_activite_accessoire" || ob.sousProfil === "chomeur" || ob.sousProfil === "demandeur_emploi") {
      modules.socialOnem = true;
    }
    if (flags.complementPro || primary === "chomage_activite_accessoire") {
      modules.selfEmployedTax = true;
    }
  }
  if (biens > 0 || flags.immobilier || primary === "immobilier") {
    modules.ippImmobilier = true;
  }
  if (flags.mobilier || primary === "mobilier_investissements") {
    modules.ippMobilier = true;
  }
  if (flags.etranger || primary === "revenus_etrangers") {
    modules.foreignIncome = true;
  }
  if (flags.collaboratif || primary === "divers_collaboratif") {
    modules.collaborative = true;
  }
  if (primary === "mixte" || flags.mixte) {
    modules.ippSalarie = true;
    modules.ippMobilier = modules.ippMobilier || !!flags.mobilier;
    modules.ippImmobilier = modules.ippImmobilier || biens > 0 || !!flags.immobilier;
  }

  return { primarySituation: primary, modules, revenueFlags: flags };
}
