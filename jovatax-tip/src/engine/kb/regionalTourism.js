// @ts-check
/**
 * Hébergement touristique court terme — corpus régional WL / VL / BXL.
 * Engine-only (`clientFacing: false`). Pas de taux inventés.
 */
import { defineRule } from "./rule.js";
import { src } from "./sources.js";

const T = ["platform-rental.test.js"];

/** @typedef {"WL"|"VL"|"BXL"} TourismRegion */

export const TOURISM_REGIONS = /** @type {const} */ (["WL", "VL", "BXL"]);

/**
 * Gaps explicitement non couverts par le corpus tip actuel.
 * Ne jamais marquer CONFIRMED sans document utilisateur.
 */
export const REGIONAL_TOURISM_GAPS = Object.freeze({
  spiExtract: {
    id: "GAP_SPI_EXTRACT",
    label: "Extrait SPI / casier judiciaire (délivrance et modèle exact)",
    statusWhenMissing: "MISSING_INFORMATION",
    statusWhenUnverified: "ACCOUNTANT_REQUIRED",
  },
  communePermit: {
    id: "GAP_COMMUNE_PERMIT",
    label: "Permis / attestation d'urbanisme communaux",
    statusWhenMissing: "ACCOUNTANT_REQUIRED",
    statusWhenUnverified: "ACCOUNTANT_REQUIRED",
  },
});

export const REGIONAL_TOURISM_SOURCE = Object.freeze({
  clientFacing: false,
  printable: false,
  exposure: "engine_only",
  corpusDir: "media/jovatax-airbnb-spf-sources",
  gaps: REGIONAL_TOURISM_GAPS,
});

/** @param {string|null|undefined} raw */
export function normalizeTourismRegion(raw) {
  if (raw == null || raw === "") return null;
  const s = String(raw).trim().toLowerCase();
  if (["wl", "wallonie", "wallonia", "wa", "w"].includes(s)) return "WL";
  if (["vl", "vlaanderen", "flandre", "flanders", "vg", "vlaams"].includes(s)) return "VL";
  if (["bxl", "bruxelles", "brussels", "bru", "be-bru", "rb"].includes(s)) return "BXL";
  return null;
}

export const REGIONAL_TOURISM_RULES = [
  defineRule({
    id: "IPP_TOURISM_REGION_GATE",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Les règles d'hébergement touristique (enregistrement, dossier, contrôles) sont régionales : Wallonie, Vlaanderen ou Bruxelles-Capitale. Sans région du bien, le chemin conformité ne peut pas être tranché.",
    calculation: { formula: "gate(region ∈ {WL,VL,BXL})", params: { regions: ["WL", "VL", "BXL"] } },
    confidence: "HIGH",
    sourceInternal: [
      src("NOTAIRE_AIRBNB", "Les régions fixent des règles"),
      src("TW_HEBERGEMENTS", "Code wallon du tourisme"),
      src("TV_HOME", "Vlaams Logiesdecreet"),
      src("BXL_DOSSIER", "Déclaration préalable Bruxelles"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_TOURISM_WL_REGISTER",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Wallonie : tout hébergement touristique payant (≥ 1 nuit) doit être enregistré avant location auprès de Tourisme Wallonie ; ASI/ACS et extrait de casier judiciaire requis (sauf exceptions documentées).",
    taxpayerTypes: ["particulier", "proprietaire", "independant", "salarie", "dirigeant", "profession_liberale", "remplacement"],
    conditions: ["Région Wallonie", "Hébergement touristique payant"],
    calculation: {
      formula: "enregistrement préalable → n° ; documents ASI/ACS + casier",
      params: {
        region: "WL",
        requiredDocs: ["registration", "fireSafetyOrSimplified", "criminalRecordExtract"],
        minNights: 1,
        gaps: ["spiExtract", "communePermit"],
      },
    },
    confidence: "HIGH",
    sourceInternal: [
      src("TW_HEBERGEMENTS", "S'enregistrer (OBLIGATOIRE)"),
      src("NOTAIRE_AIRBNB", "5 conditions à respecter en Wallonie"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_TOURISM_WL_URBANISM_GAP",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Wallonie : depuis 2023, certains hébergements touristiques doivent aussi obtenir un permis d'urbanisme auprès de la commune (Code wallon de l'aménagement du territoire). Vérification communale hors corpus générique.",
    calculation: {
      formula: "permis urbanisme communal si applicable",
      params: { region: "WL", gap: "communePermit" },
    },
    confidence: "MEDIUM",
    requiresVerification: true,
    sourceInternal: [src("TW_HEBERGEMENTS", "Permis d'urbanisme auprès de la commune")],
    tests: T,
  }),
  defineRule({
    id: "IPP_TOURISM_VL_AANMELDING",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Vlaanderen : tout logies payant pour touristes doit être aangemeld bij Toerisme Vlaanderen (Logiesdecreet), y compris locations occasionnelles via Airbnb/Booking ; un registratienummer est délivré.",
    conditions: ["Région flamande", "Logies payant"],
    calculation: {
      formula: "aanmelding → registratienummer",
      params: {
        region: "VL",
        requiredDocs: ["aanmelding", "fireSafety", "insurance", "titleOrLease"],
        gaps: ["communePermit", "spiExtract"],
      },
    },
    confidence: "HIGH",
    sourceInternal: [
      src("TV_AANMELDING", "Verplichte aanmelding van je logies"),
      src("TV_HOME", "Een logies uitbaten?"),
      src("NOTAIRE_AIRBNB", "Règles régionales — Flandre (contexte article)"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_TOURISM_BXL_DOSSIER",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Bruxelles : déclaration préalable auprès de Bruxelles Économie et Emploi ; exploitation seulement après numéro d'enregistrement et logo. Dossier : identité, casier, assurance RC, titre/bail, copropriété si applicable, ASI/ACS, attestation urbanisme, plan, photos.",
    conditions: ["Région de Bruxelles-Capitale"],
    calculation: {
      formula: "dossier complet → n° enregistrement",
      params: {
        region: "BXL",
        requiredDocs: [
          "identity",
          "criminalRecordExtract",
          "civilLiabilityInsurance",
          "propertyTaxOrLeaseConsent",
          "coproprietyConsentIfAny",
          "fireSafetyOrSimplified",
          "urbanismAttestation",
          "plan",
          "photos",
        ],
        gaps: ["spiExtract", "communePermit"],
      },
    },
    confidence: "HIGH",
    sourceInternal: [
      src("BXL_DOSSIER", "Dossier de déclaration préalable (particulier)"),
      src("NOTAIRE_AIRBNB", "Conditions à remplir à Bruxelles"),
    ],
    tests: T,
  }),
  defineRule({
    id: "IPP_TOURISM_BXL_CONTROLS",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Bruxelles : inspecteurs habilités à interroger, consulter documents et accéder aux locaux ; sanctions possibles = amende administrative (montants publiés + décimes), suspension ou retrait du numéro d'enregistrement.",
    calculation: {
      formula: "contrôle → amende | suspension | retrait",
      params: {
        region: "BXL",
        fineBefore2026Feb1: { min: 332.8, max: 33280 },
        fineFrom2026Feb1: { min: 416, max: 41600 },
      },
    },
    confidence: "HIGH",
    sourceInternal: [src("BXL_CONTROLES", "Sanctions en cas de non-respect")],
    tests: T,
  }),
  defineRule({
    id: "IPP_TOURISM_GAP_SPI_COMMUNE",
    domain: "IPP",
    category: "immobilier",
    taxYear: null,
    rule: "Hors corpus tip actuel : la validité concrète de l'extrait SPI/casier et du permis ou de l'attestation d'urbanisme communaux reste à confirmer dossier par dossier — jamais inventée.",
    calculation: {
      formula: "gaps → MISSING | ACCOUNTANT_REQUIRED",
      params: { gaps: ["spiExtract", "communePermit"] },
    },
    confidence: "HIGH",
    requiresVerification: true,
    sourceInternal: [
      src("BXL_DOSSIER", "Casier judiciaire ; attestation urbanisme (commune)"),
      src("TW_HEBERGEMENTS", "Extrait de casier ; permis d'urbanisme communal"),
      src("TV_AANMELDING", "Attesten en documenten ; stedenbouwkundige regels"),
    ],
    tests: T,
  }),
];
