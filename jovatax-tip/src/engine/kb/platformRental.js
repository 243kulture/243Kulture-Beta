// @ts-check
/**
 * SPF Finances — location via plateforme (Airbnb / Booking).
 * Engine corpus only (`sourceInternal`); never client-facing IA sources.
 */
import { defineRule } from "./rule.js";
import { src } from "./sources.js";

const T = ["platform-rental.test.js"];
const SPF = [
  src("SPF_AIRBNB_PLATFORM", "Location via une plateforme en ligne (AirBNB, Booking, etc.)"),
  src("SPF_LOCATION_PARTICULIER", "Location meublée et services"),
];

export const PLATFORM_RENTAL_SOURCE = Object.freeze({
  clientFacing: false,
  printable: false,
  exposure: "engine_only",
  corpusDir: "media/jovatax-airbnb-spf-sources",
});

export const PLATFORM_RENTAL_RULES = [
  defineRule({
    id: "IPP_PLATFORM_RENTAL_DECLARE",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Les revenus d'une location via une plateforme en ligne (Airbnb, Booking, etc.) doivent être déclarés ; la plateforme envoie en principe une fiche fiscale annuelle des revenus bruts.",
    conditions: ["Location via plateforme en ligne"],
    confidence: "HIGH",
    sourceInternal: SPF,
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_RENTAL_PATH_TREE",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Le traitement dépend du statut : meublé avec/sans services supplémentaires, et activité professionnelle ou non. Les plateformes agréées d'économie collaborative et les locations professionnelles ont des règles distinctes.",
    calculation: {
      formula: "arbre : services? × professionnel?",
      params: {
        branches: [
          "furnished_services_professional",
          "furnished_services_non_professional",
          "furnished_no_services_professional",
          "furnished_no_services_non_professional",
        ],
      },
    },
    confidence: "HIGH",
    sourceInternal: SPF,
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_NONPRO_FURNISHED_SPLIT",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Location meublée hors activité professionnelle à une personne physique pour usage privé : revenus immobiliers (cadre III) et revenus de location des meubles comme revenus mobiliers (cadre VII).",
    conditions: [
      "Hors activité professionnelle",
      "Locataire personne physique",
      "Usage non professionnel du bien",
      "Bien meublé",
    ],
    calculation: {
      formula: "cadre III (immeuble) + cadre VII (meubles)",
      params: {
        realEstateBox: "III",
        furnitureBox: "VII",
        realEstateCodes: ["1106", "2106"],
        furnitureCodes: ["1156", "2156"],
      },
    },
    confidence: "HIGH",
    sourceInternal: [
      ...SPF,
      src("SPF_LOCATION_PARTICULIER", "Pour la location des meubles", "Codes 1156/2156 ; page plateforme : cadre VII"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_NONPRO_SERVICES",
    domain: "IPP",
    category: "divers",
    taxYear: null,
    rule: "Services supplémentaires payants (ménage, petit-déjeuner, linge, etc.) hors activité professionnelle : indemnités à déclarer comme bénéfices et profits de prestations fortuites ou occasionnelles (cadre XV — revenus divers).",
    conditions: ["Services supplémentaires contre paiement", "Hors activité professionnelle"],
    calculation: {
      formula: "indemnités brutes cadre XV ; frais réels éventuels",
      params: {
        servicesBox: "XV",
        grossCodes: ["1200", "2200"],
        realChargeCodes: ["1201", "2201"],
        distinctRate: 0.33,
      },
    },
    confidence: "HIGH",
    sourceInternal: [
      src("SPF_AIRBNB_PLATFORM", "Services supplémentaires"),
      src("SPF_LOCATION_PARTICULIER", "Pour les services supplémentaires"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_FURNITURE_FORFAIT",
    domain: "IPP",
    category: "mobilier",
    taxYear: null,
    rule: "Sauf mention contraire au contrat, le loyer brut du mobilier est fixé forfaitairement à 40 % du loyer total ; les frais forfaitaires des meubles sont 50 % de ce brut (sinon frais réels hors intérêts). Taux de principe 30 %.",
    calculation: {
      formula: "net meubles = loyer × 40 % × (1 − 50 %) ; impôt ≈ net × 30 %",
      params: { furnitureShare: 0.4, furnitureCharges: 0.5, furnitureRate: 0.3 },
    },
    exceptions: ["Répartition différente prévue dans le contrat de location"],
    confidence: "HIGH",
    sourceInternal: [
      src("SPF_LOCATION_PARTICULIER", "Pour la location des meubles"),
      src("IPP_III", "Location d'un bien meublé"),
      src("IPP_IV", "Location de meubles — exemples a et b"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_RC_TAXABLE",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Pour la partie immobilière louée à un particulier usage privé : déclarer le RC non indexé (code 1106/2106). Montant imposable = RC indexé × 1,4. Coefficient d'indexation publié SPF par année de revenus.",
    calculation: {
      formula: "round(RC_non_indexé × coef) × 1,4",
      params: {
        builtMarkup: 1.4,
        indexByIncomeYear: { 2025: 2.2446, 2026: 2.3 },
        codes: ["1106", "2106"],
      },
    },
    confidence: "HIGH",
    sourceInternal: [
      src("SPF_LOCATION_PARTICULIER", "Sur quel montant êtes-vous imposé ?"),
      src("SPF_LOCATION_PARTICULIER", "Pour la location du bien immobilier bâti"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_PRORATA",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Partie du bien louée et/ou location une partie de l'année : RC non indexé au prorata de la surface (ou partie) et du nombre de jours de location ; indivision selon la quote-part.",
    calculation: {
      formula: "RC × surfaceShare × (jours / jours année) × ownershipShare",
      params: {},
    },
    confidence: "HIGH",
    sourceInternal: [
      src("SPF_LOCATION_PARTICULIER", "Location d'une partie d'un bien"),
      src("SPF_LOCATION_PARTICULIER", "Copropriétaire"),
      src("IPP_III", "Achat ou vente en cours d'année ; Indivision"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_GLOBAL_PRICE_SPLIT",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Si loyer et services sont compris dans un prix global, le montant doit être ventilé entre bien immobilier, meubles et services.",
    confidence: "HIGH",
    sourceInternal: [src("SPF_LOCATION_PARTICULIER", "Tout est compris dans un prix global")],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_PROFESSIONAL",
    domain: "IPP",
    category: "divers",
    taxYear: null,
    rule: "Si la location et/ou les services sont réguliers et organisés de manière professionnelle, l'ensemble des revenus se déclare en revenus professionnels (bénéfices cadre XVII codes 1600/2600 ou profits cadre XVIII codes 1650/2650).",
    calculation: {
      formula: "tous revenus → cadre XVII ou XVIII",
      params: { benefitCodes: ["1600", "2600"], profitCodes: ["1650", "2650"] },
    },
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [
      src("SPF_LOCATION_PARTICULIER", "Revenus professionnels ?"),
      src("SPF_AIRBNB_PLATFORM", "Activité de manière professionnelle"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_COLLAB_ELIGIBILITY",
    domain: "IPP",
    category: "divers",
    taxYear: null,
    rule: "Régime économie collaborative potentiel seulement si plateforme agréée et combinaison location + services (accueil physique, déjeuner, linge…) hors activité professionnelle. Location seule sans services : régime exclu.",
    conditions: [
      "Plateforme électronique agréée",
      "Services inclus (accueil, petit-déjeuner, linge…)",
      "Hors activité professionnelle",
    ],
    exceptions: ["Location uniquement sans services"],
    confidence: "HIGH",
    sourceInternal: [
      src("SPF_LOCATION_PARTICULIER", "Plateforme de location"),
      src("SPF_DECL_PART2_2026", "Bénéfices ou profits de services — économie collaborative"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_COLLAB_CAPS",
    domain: "IPP",
    category: "divers",
    taxYear: null,
    rule: "Plafonds bruts collab + activités d'association publiés SPF : 7.700 € (revenus 2025) et 7.460 € (revenus 2024). Au-delà, les revenus de services collab deviennent en principe professionnels.",
    calculation: {
      formula: "brut ≤ plafond année → divers collab ; sinon → professionnel (sauf preuve contraire)",
      params: { capByIncomeYear: { 2024: 7460, 2025: 7700 } },
    },
    confidence: "HIGH",
    sourceInternal: [src("SPF_DECL_PART2_2026", "Plafonds 7.700 € (2025) / 7.460 € (2024)")],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_COLLAB_AGGREGATE_GROSS",
    domain: "IPP",
    category: "divers",
    taxYear: null,
    rule: "En collab avec usage de biens mobiliers et/ou immobiliers (ex. chambre meublée avec petit-déjeuner), le montant brut entier (biens + services) va à la rubrique collab ; pas de ventilation séparée aux cadres III, VII ou XV A.",
    confidence: "HIGH",
    sourceInternal: [src("SPF_DECL_PART2_2026", "Utilisation de biens mobiliers et/ou immobiliers")],
    tests: T,
  }),
  defineRule({
    id: "IPP_PLATFORM_VAT_FURNISHED",
    domain: "VAT",
    category: "regime",
    taxYear: null,
    rule: "Location meublée > 3 mois : toujours exonérée de TVA. < 3 mois : hôtels/motels toujours soumis ; établissements similaires soumis si au moins un service accessoire (réception physique, linge hebdomadaire, petit-déjeuner quotidien).",
    calculation: {
      formula: "gate TVA selon durée et services accessoires",
      params: { exemptAboveMonths: 3 },
    },
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [src("SPF_AIRBNB_PLATFORM", "Comment savoir si je suis soumis à la TVA pour la location d'un bien meublé ?")],
    tests: T,
  }),
];
