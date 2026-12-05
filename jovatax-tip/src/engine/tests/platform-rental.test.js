import { describe, it, expect } from "vitest";
import {
  platformRentalIncome,
  assessRegionalTourismCompliance,
  computeIPP,
} from "../engines/ippEngine.js";
import { ruleEngine } from "../core/ruleEngine.js";
import {
  normalizeTourismRegion,
  REGIONAL_TOURISM_GAPS,
  REGIONAL_TOURISM_SOURCE,
  TOURISM_REGIONS,
} from "../kb/regionalTourism.js";
import { PLATFORM_RENTAL_SOURCE } from "../kb/platformRental.js";
import { SOURCES } from "../kb/sources.js";
import { createRun } from "../core/run.js";

/** Rule ids that must appear in this file (kb.test contract). */
const PLATFORM_RULE_IDS = [
  "IPP_PLATFORM_RENTAL_DECLARE",
  "IPP_PLATFORM_RENTAL_PATH_TREE",
  "IPP_PLATFORM_NONPRO_FURNISHED_SPLIT",
  "IPP_PLATFORM_NONPRO_SERVICES",
  "IPP_PLATFORM_FURNITURE_FORFAIT",
  "IPP_PLATFORM_RC_TAXABLE",
  "IPP_PLATFORM_PRORATA",
  "IPP_PLATFORM_GLOBAL_PRICE_SPLIT",
  "IPP_PLATFORM_PROFESSIONAL",
  "IPP_PLATFORM_COLLAB_ELIGIBILITY",
  "IPP_PLATFORM_COLLAB_CAPS",
  "IPP_PLATFORM_COLLAB_AGGREGATE_GROSS",
  "IPP_PLATFORM_VAT_FURNISHED",
];

const TOURISM_RULE_IDS = [
  "IPP_TOURISM_REGION_GATE",
  "IPP_TOURISM_WL_REGISTER",
  "IPP_TOURISM_WL_URBANISM_GAP",
  "IPP_TOURISM_VL_AANMELDING",
  "IPP_TOURISM_BXL_DOSSIER",
  "IPP_TOURISM_BXL_CONTROLS",
  "IPP_TOURISM_GAP_SPI_COMMUNE",
];

describe("corpus engine-only (never client-facing)", () => {
  it("PLATFORM_RENTAL_SOURCE et REGIONAL_TOURISM_SOURCE sont engine_only", () => {
    expect(PLATFORM_RENTAL_SOURCE.clientFacing).toBe(false);
    expect(PLATFORM_RENTAL_SOURCE.exposure).toBe("engine_only");
    expect(REGIONAL_TOURISM_SOURCE.clientFacing).toBe(false);
    expect(REGIONAL_TOURISM_SOURCE.exposure).toBe("engine_only");
  });
  it("sources SPF / régionales marquées clientFacing false", () => {
    for (const key of [
      "SPF_AIRBNB_PLATFORM",
      "SPF_LOCATION_PARTICULIER",
      "SPF_DECL_PART2_2026",
      "TW_HEBERGEMENTS",
      "TV_HOME",
      "TV_AANMELDING",
      "NOTAIRE_AIRBNB",
      "BXL_CONTROLES",
      "BXL_DOSSIER",
    ]) {
      expect(SOURCES[key].clientFacing).toBe(false);
    }
  });
  it("gaps SPI + commune documentés", () => {
    expect(REGIONAL_TOURISM_GAPS.spiExtract.id).toBe("GAP_SPI_EXTRACT");
    expect(REGIONAL_TOURISM_GAPS.communePermit.id).toBe("GAP_COMMUNE_PERMIT");
  });
});

describe("normalizeTourismRegion", () => {
  it.each([
    ["wallonie", "WL"],
    ["WL", "WL"],
    ["flandre", "VL"],
    ["vlaanderen", "VL"],
    ["bruxelles", "BXL"],
    ["BXL", "BXL"],
    ["?", null],
  ])("%s → %s", (raw, expected) => expect(normalizeTourismRegion(raw)).toBe(expected));
  it("TOURISM_REGIONS = WL VL BXL", () => expect([...TOURISM_REGIONS]).toEqual(["WL", "VL", "BXL"]));
});

describe("IPP_PLATFORM_* — path SPF personnalisé", () => {
  it("incomplete status → MISSING_INFORMATION / ESTIMATE (pas de taux inventé)", () => {
    const res = platformRentalIncome({
      userStatus: "particulier",
      region: "WL",
      taxYear: 2026,
      incomeYear: 2025,
    });
    expect(["MISSING_INFORMATION", "ACCOUNTANT_REQUIRED"]).toContain(res.confidence.status);
    expect(res.missingInformation.length).toBeGreaterThan(0);
  });

  it("IPP_PLATFORM_NONPRO_FURNISHED_SPLIT + meubles ESTIMATE (SPF 40/50/30)", () => {
    const res = platformRentalIncome({
      userStatus: "particulier",
      region: "bruxelles",
      taxYear: 2026,
      incomeYear: 2025,
      furnished: true,
      offersExtraServices: false,
      professionalActivity: false,
      guestIsNaturalPersonPrivateUse: true,
      approvedCollaborativePlatform: false,
      grossRental: 10000,
      unindexedRC: 450,
      rentalDays: 365,
      tourismRegistered: true,
      hasSpiExtract: true,
      hasCommunePermit: true,
      hasFireSafetyAttestation: true,
    });
    expect(res.result.boxes.furniture.taxEstimate).toBe(600); // 10000*0.4*0.5*0.3
    expect(res.result.boxes.realEstate.taxableBase).toBe(1414); // round(450*2.2446)=1010 × 1.4
    expect(res.result.path).toContain("non_professional_furnished");
    expect(res.confidence.reasons.some((r) => r.status === "ESTIMATE")).toBe(true);
    // gaps SPI/commune → ACCOUNTANT_REQUIRED même si déclarés (non vérifiés)
    expect(res.result.tourismCompliance.status).toBe("ACCOUNTANT_REQUIRED");
  });

  it("IPP_PLATFORM_NONPRO_SERVICES — 33 % de principe", () => {
    const res = platformRentalIncome({
      userStatus: "salarie",
      region: "VL",
      taxYear: 2026,
      incomeYear: 2025,
      offersExtraServices: true,
      professionalActivity: false,
      guestIsNaturalPersonPrivateUse: true,
      approvedCollaborativePlatform: false,
      grossRental: 8000,
      grossServices: 1000,
      unindexedRC: 500,
      rentalDays: 200,
      tourismRegistered: true,
      hasSpiExtract: false,
      hasCommunePermit: false,
    });
    expect(res.result.boxes.services.taxEstimate).toBe(330);
    expect(res.result.path).toContain("with_services");
  });

  it("IPP_PLATFORM_PROFESSIONAL → ACCOUNTANT_REQUIRED", () => {
    const res = platformRentalIncome({
      userStatus: "independant",
      region: "WL",
      professionalActivity: true,
      offersExtraServices: true,
      grossRental: 20000,
      tourismRegistered: true,
    });
    expect(res.confidence.status).toBe("ACCOUNTANT_REQUIRED");
    expect(res.result.path).toContain("professional");
  });

  it("IPP_PLATFORM_COLLAB_CAPS — plafond 7700 (revenus 2025)", () => {
    expect(ruleEngine.params("IPP_PLATFORM_COLLAB_CAPS").capByIncomeYear[2025]).toBe(7700);
    expect(ruleEngine.params("IPP_PLATFORM_COLLAB_CAPS").capByIncomeYear[2024]).toBe(7460);
    const over = platformRentalIncome({
      region: "BXL",
      taxYear: 2026,
      incomeYear: 2025,
      offersExtraServices: true,
      professionalActivity: false,
      approvedCollaborativePlatform: true,
      grossRental: 5000,
      grossServices: 3000,
      tourismRegistered: true,
    });
    expect(over.result.path).toContain("collaborative");
    expect(over.accountantRequired).toBe(true);
  });

  it("IPP_PLATFORM_GLOBAL_PRICE_SPLIT → ACCOUNTANT_REQUIRED si non ventilé", () => {
    const res = platformRentalIncome({
      region: "WL",
      offersExtraServices: true,
      professionalActivity: false,
      guestIsNaturalPersonPrivateUse: true,
      globalPrice: true,
      grossRental: 12000,
      tourismRegistered: true,
    });
    expect(res.accountantRequired).toBe(true);
  });

  it("IPP_PLATFORM_RC_TAXABLE — année sans coef → ACCOUNTANT_REQUIRED (pas inventé)", () => {
    const res = platformRentalIncome({
      region: "VL",
      taxYear: 2030,
      incomeYear: 2029,
      offersExtraServices: false,
      professionalActivity: false,
      guestIsNaturalPersonPrivateUse: true,
      unindexedRC: 400,
      rentalDays: 100,
      grossRental: 5000,
      tourismRegistered: true,
    });
    expect(res.accountantRequired).toBe(true);
    expect(res.result.boxes.realEstate.taxableBase).toBeNull();
  });

  it("IPP_PLATFORM_VAT_FURNISHED — > 3 mois exonéré ESTIMATE", () => {
    const res = platformRentalIncome({
      region: "WL",
      offersExtraServices: false,
      professionalActivity: false,
      guestIsNaturalPersonPrivateUse: true,
      stayUsualDays: 120,
      grossRental: 1000,
      tourismRegistered: true,
    });
    expect(res.result.vatGate.liable).toBe(false);
  });

  it("computeIPP absorbe platformRentals", () => {
    const res = computeIPP({
      taxpayerType: "salarie",
      professionalIncome: 17000,
      communalRate: 0,
      platformRentals: [
        {
          region: "BXL",
          offersExtraServices: false,
          professionalActivity: false,
          guestIsNaturalPersonPrivateUse: true,
          grossRental: 5000,
          tourismRegistered: false,
        },
      ],
    });
    expect(res.result.platformRentals.length).toBe(1);
    expect(res.accountantRequired || res.confidence.status !== "CONFIRMED").toBe(true);
  });

  it("toutes les règles plateforme sont résolubles", () => {
    PLATFORM_RULE_IDS.forEach((id) => expect(() => ruleEngine.get(id)).not.toThrow());
  });
});

describe("IPP_TOURISM_* — gate régional WL/VL/BXL", () => {
  it("sans région → MISSING_INFORMATION", () => {
    const run = createRun("test.tourism", {});
    const c = assessRegionalTourismCompliance(run, {});
    expect(c.region).toBeNull();
    expect(c.status).toBe("MISSING_INFORMATION");
  });

  it("IPP_TOURISM_WL_REGISTER — non enregistré → ACCOUNTANT_REQUIRED", () => {
    const res = platformRentalIncome({
      region: "WL",
      tourismRegistered: false,
      offersExtraServices: false,
      professionalActivity: false,
    });
    expect(res.result.tourismCompliance.region).toBe("WL");
    expect(res.accountantRequired).toBe(true);
    expect(res.result.tourismCompliance.gaps).toContain("GAP_SPI_EXTRACT");
    expect(res.result.tourismCompliance.gaps).toContain("GAP_COMMUNE_PERMIT");
  });

  it("IPP_TOURISM_VL_AANMELDING — aanmelding manquante", () => {
    const res = platformRentalIncome({
      region: "vlaanderen",
      offersExtraServices: false,
      professionalActivity: false,
    });
    expect(res.result.tourismCompliance.region).toBe("VL");
    expect(res.missingInformation.some((m) => m.field.includes("tourism"))).toBe(true);
  });

  it("IPP_TOURISM_BXL_DOSSIER + IPP_TOURISM_BXL_CONTROLS", () => {
    expect(ruleEngine.params("IPP_TOURISM_BXL_CONTROLS").fineFrom2026Feb1.max).toBe(41600);
    const res = platformRentalIncome({
      region: "BXL",
      tourismRegistered: true,
      offersExtraServices: false,
      professionalActivity: false,
      hasSpiExtract: null,
      hasCommunePermit: null,
    });
    expect(res.result.tourismCompliance.checks.some((c) => c.id === "BXL_REGISTRATION")).toBe(true);
    expect(res.accountantRequired).toBe(true); // commune permit gap
  });

  it("IPP_TOURISM_GAP_SPI_COMMUNE — gaps jamais CONFIRMED", () => {
    const res = platformRentalIncome({
      region: "WL",
      tourismRegistered: true,
      hasSpiExtract: true,
      hasCommunePermit: true,
      offersExtraServices: false,
      professionalActivity: false,
    });
    expect(res.result.tourismCompliance.status).toBe("ACCOUNTANT_REQUIRED");
    expect(res.confidence.status).not.toBe("CONFIRMED");
  });

  it("IPP_TOURISM_WL_URBANISM_GAP sourcée", () => {
    expect(ruleEngine.get("IPP_TOURISM_WL_URBANISM_GAP").rule.sourceInternal.length).toBeGreaterThan(0);
  });

  it("toutes les règles tourisme régionales sont résolubles", () => {
    TOURISM_RULE_IDS.forEach((id) => expect(() => ruleEngine.get(id)).not.toThrow());
  });
});
