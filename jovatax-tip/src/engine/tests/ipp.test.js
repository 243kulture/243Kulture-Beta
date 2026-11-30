import { describe, it, expect } from "vitest";
import {
  computeIPP, dependentStatus, authorRights, capitalizedAlimony, subletting, advertising, furnishedRental,
  lifeAnnuity, propertyWithholding, realEstateGain, foreignDividendPressure,
} from "../engines/ippEngine.js";
import { ruleEngine } from "../core/ruleEngine.js";

const p = (id) => ruleEngine.params(id, { taxYear: 2025 });
const ipp = (i) => computeIPP({ communalRate: 0, ...i });

describe("IPP_BAREME_PROGRESSIF / IPP_FORFAIT_SALARIE", () => {
  it("salarié 17.000 € : forfait 5.100, impôt de base 2.975", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 17000 }).result;
    expect(r.professionalExpenses.retained).toBe(5100);
    expect(r.baseTax).toBe(2975);
  });
  it("forfait salarié plafonné (limite)", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 100000 }).result.professionalExpenses.retained).toBe(p("IPP_FORFAIT_SALARIE").cap);
  });
  it("revenu nul : aucun impôt", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 0 }).result.totalTax).toBe(0);
  });
});

describe("IPP_FORFAIT_PROFITS", () => {
  it("profit 35.000 € : forfait 3.626,17, IB 10.349,22", () => {
    const r = ipp({ taxpayerType: "profession_liberale", professionalIncome: 35000 }).result;
    expect(r.professionalExpenses.flat).toBe(3626.17);
    expect(r.baseTax).toBe(10349.22);
  });
  it("profit 80.000 € : forfait 4.976,17, IB 31.326,92", () => {
    const r = ipp({ taxpayerType: "profession_liberale", professionalIncome: 80000 }).result;
    expect(r.professionalExpenses.flat).toBe(4976.17);
    expect(r.baseTax).toBe(31326.92);
  });
  it("plafond atteint pour un profit élevé", () => {
    expect(ipp({ taxpayerType: "profession_liberale", professionalIncome: 500000 }).result.professionalExpenses.flat).toBe(5050);
  });
});

describe("IPP_FORFAIT_DIRIGEANT / IPP_FORFAIT_LONGS_DEPLACEMENTS (conflit)", () => {
  it("gérant 55.000 € à 80 km : deux variantes, RULE_CONFLICT", () => {
    const res = ipp({ taxpayerType: "dirigeant", professionalIncome: 55000, commuteKm: 80 });
    expect(res.confidence.status).toBe("RULE_CONFLICT");
    expect(res.conflicts).toContain("CONFLICT_LONGS_DEPLACEMENTS_DIRIGEANT");
    expect(res.result.professionalExpenses.retained).toBe(1650);
    const withSupplement = res.result.variants.find((v) => v.label.startsWith("avec"));
    expect(withSupplement.flat).toBe(1725);
    expect(withSupplement.baseTax).toBe(20452.5);
  });
  it("salarié à 110 km : forfait complémentaire de 125 €", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 17000, commuteKm: 110 }).result;
    expect(r.professionalExpenses.flat).toBe(5100 + 125);
  });
  it("sous 75 km : aucun supplément", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 17000, commuteKm: 74 }).result.professionalExpenses.flat).toBe(5100);
  });
});

describe("IPP_FRAIS_REELS / IPP_FORFAIT_BENEFICE / IPP_REMPLACEMENT_FRAIS_REELS_SEULS", () => {
  it("enseignant : frais réels 6.300 > forfait → IB 12.296", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 42000, realExpenses: 6300 }).result;
    expect(r.professionalExpenses.method).toBe("reels");
    expect(r.baseTax).toBe(12296);
  });
  it("frais réels 8.072,26 sur 45.000 € → IB 12.848,48", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 45000, realExpenses: 8072.26 }).result.baseTax).toBe(12848.48);
  });
  it("salarié : forfait retenu d'office s'il est plus élevé", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 42000, realExpenses: 1000 }).result.professionalExpenses.method).toBe("forfait");
  });
  it("profession libérale : pas de bascule automatique", () => {
    expect(ipp({ taxpayerType: "profession_liberale", professionalIncome: 35000, realExpenses: 1000 }).result.professionalExpenses.retained).toBe(1000);
  });
  it("forfait bénéfice (paramètre à confirmer → estimation)", () => {
    const res = ipp({ taxpayerType: "independant", professionalIncome: 10000 });
    expect(res.result.professionalExpenses.flat).toBe(3000);
    expect(res.confidence.reasons.some((r) => r.status === "ESTIMATE")).toBe(true);
  });
  it("revenus de remplacement : uniquement frais réels", () => {
    expect(ipp({ taxpayerType: "remplacement", professionalIncome: 15000 }).result.professionalExpenses.retained).toBe(0);
  });
  it("mode strict : paramètre à confirmer → vérification professionnelle", () => {
    expect(computeIPP({ taxpayerType: "independant", professionalIncome: 10000, communalRate: 0 }, { strict: true }).accountantRequired).toBe(true);
  });
});

describe("IPP_QUOTITE_EXEMPTEE / IPP_BAREME_QUOTITE_EXEMPTEE / IPP_COPARENTE", () => {
  it("isolé, salaire 35.000, 1 enfant : QE 14.410, RIQE 3.767, IR 5.626,50", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 35000, household: { children: 1 } }).result;
    expect(r.exemptQuota.total).toBe(14410);
    expect(r.exemptReduction).toBe(3767);
    expect(r.incomeTax).toBe(5626.5);
  });
  it("coparenté, salaire 55.000 : QE 13.450, RIQE 3.479, IR 14.961", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 55000, household: { children: 1, coparenting: true } }).result;
    expect(r.exemptQuota.total).toBe(13450);
    expect(r.exemptReduction).toBe(3479);
    expect(r.incomeTax).toBe(14961);
  });
  it("au-delà de 4 enfants : supplément par enfant", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 30000, household: { status: "marie", spouseIncome: 10000, children: 5 } }).result.exemptQuota.childPart).toBe(17940 + 6850);
  });
  it("suppléments pour enfants attribués au partenaire qui gagne le plus", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 20000, household: { status: "marie", spouseIncome: 40000, children: 2 } }).result;
    expect(r.exemptQuota.childPart).toBe(0);
    expect(r.partnerExemptQuota.childPart).toBe(4950);
  });
  it("frais de garde déduits : pas de supplément enfant < 3 ans", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 30000, household: { children: 1, childrenUnder3: 1, childcareDeducted: true } }).result;
    expect(r.exemptQuota.childPart).toBe(1920);
  });
});

describe("IPP_IMPOSITION_COMMUNE / IPP_QUOTIENT_CONJUGAL", () => {
  it("marié, profit 48.000, 4 enfants dont 1 < 3 ans : QE 29.230, RIQE 9.697,5, IR 6.326,22, info manquante", () => {
    const res = ipp({ taxpayerType: "profession_liberale", professionalIncome: 48000, household: { status: "marie", children: 4, childrenUnder3: 1 } });
    expect(res.result.exemptQuota.total).toBe(29230);
    expect(res.result.exemptReduction).toBe(9697.5);
    expect(res.result.incomeTax).toBe(6326.22);
    expect(res.confidence.status).toBe("MISSING_INFORMATION");
    expect(res.missingInformation.map((m) => m.field)).toContain("household.spouseIncome");
  });
  it("partenaire sans revenu : quotient conjugal plafonné", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 80000, household: { status: "marie", spouseIncome: 0 } }).result;
    expect(r.conjugalQuotient).toBe(p("IPP_QUOTIENT_CONJUGAL").cap);
  });
  it("revenus équilibrés : pas de quotient conjugal", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 40000, household: { status: "marie", spouseIncome: 38000 } }).result.conjugalQuotient).toBe(0);
  });
});

describe("IPP_CREDIT_IMPOT_ENFANT / IPP_GLOBALISATION_MOBILIER / IPP_EXONERATION_DIVIDENDES / IPP_PRECOMPTE_MOBILIER", () => {
  it("revenus mobiliers ex. 2 : total 14.668,06, crédit enfant 99,98, remboursable 2.517,94", () => {
    const r = ipp({
      taxpayerType: "salarie", professionalIncome: 0, household: { children: 1 },
      movable: [{ kind: "dividend", amount: 4500 }, { kind: "interest", amount: 3000, withholdingRate: 0.3 }, { kind: "interest", amount: 5000, withholdingRate: 0.15 }],
    }).result;
    expect(r.taxableIncome).toBe(14668.06);
    expect(r.baseTax).toBe(3667.02);
    expect(r.childCredit).toBe(99.98);
    expect(r.credits).toBe(2517.94);
  });
  it("dividende 5.000 net : brut 7.142,86, remboursement 2.392,76", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 0, movable: [{ kind: "dividend", amount: 5000, withholdingRate: 0.3 }] }).result;
    expect(r.taxableIncome).toBe(7142.86);
    expect(r.baseTax).toBe(1785.72);
    expect(r.credits).toBe(2392.76);
    expect(r.movable.globalised).toBe(true);
  });
  it("pas de globalisation si elle coûte plus cher", () => {
    const r = ipp({ taxpayerType: "salarie", professionalIncome: 90000, movable: [{ kind: "dividend", amount: 700, withholdingRate: 0.3 }] }).result;
    expect(r.movable.globalised).toBe(false);
    expect(r.movable.exemptionCredit).toBe(249.9);
  });
});

describe("IPP_EPARGNE_REGLEMENTEE (conflit)", () => {
  it("ex. 4 : total 17.908,57, IR 2.147,93, remboursement net 2.030,54, RULE_CONFLICT", () => {
    const res = ipp({
      taxpayerType: "salarie", professionalIncome: 0,
      movable: [{ kind: "dividend", amount: 4500, withholdingRate: 0.3 }, { kind: "interest", amount: 8000, withholdingRate: 0.2 }, { kind: "regulated_savings", amount: 2500 }],
    });
    expect(res.result.taxableIncome).toBe(17908.57);
    expect(res.result.baseTax).toBe(4790.43);
    expect(res.result.incomeTax).toBe(2147.93);
    expect(res.result.credits).toBe(4178.47);
    expect(res.result.balance).toBe(-2030.54);
    expect(res.confidence.status).toBe("RULE_CONFLICT");
  });
});

describe("IPP_TAXE_COMMUNALE / IPP_OBLIGATION_DECLARATION / IPP_DELAIS_DECLARATION", () => {
  it("commune inconnue : hypothèse et question", () => {
    const res = computeIPP({ taxpayerType: "salarie", professionalIncome: 35000 });
    expect(res.result.communalRate).toBe(p("IPP_TAXE_COMMUNALE").defaultAssumption);
    expect(res.missingInformation.map((m) => m.field)).toContain("identity.commune");
  });
  it("taux communal connu appliqué sur l'impôt État", () => {
    const r = computeIPP({ taxpayerType: "salarie", professionalIncome: 35000, communalRate: 0.075 }).result;
    expect(r.communalTax).toBe(Math.round(r.incomeTax * 0.075 * 100) / 100);
  });
  it("obligation de déclarer au-delà du seuil", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 20000 }).result.declarationRequired).toBe(true);
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 5000 }).result.declarationRequired).toBe(false);
  });
  it("délais de rentrée connus", () => {
    expect(p("IPP_DELAIS_DECLARATION").online).toBe("2025-07-15");
  });
  it("autre année : dernière version connue, estimation", () => {
    const res = computeIPP({ taxYear: 2027, taxpayerType: "salarie", professionalIncome: 17000, communalRate: 0 });
    expect(res.result.baseTax).toBe(2975);
    expect(res.confidence.reasons.some((r) => r.reason.includes("2027"))).toBe(true);
  });
});

describe("IPP_PERSONNE_A_CHARGE", () => {
  it("étudiant 8.000 € : ressources nettes 3.752, à charge", () => {
    expect(dependentStatus({ gross: 8000, kind: "student" }).result).toMatchObject({ netResources: 3752, isDependent: true });
  });
  it("étudiant 15.000 € : 9.352 > plafond, pas à charge", () => {
    expect(dependentStatus({ gross: 15000, kind: "student" }).result.isDependent).toBe(false);
  });
  it("rente alimentaire enfant 15.000 € : 8.816, à charge", () => {
    expect(dependentStatus({ gross: 15000, kind: "childAlimony" }).result.netResources).toBe(8816);
  });
});

describe("IPP_DROITS_AUTEUR (conflit au-delà du plafond)", () => {
  it("50.000 € : frais 14.612,50, précompte 5.308,13", () => {
    expect(authorRights({ gross: 50000 }).result).toMatchObject({ charges: 14612.5, withholding: 5308.13 });
  });
  it("au-delà du plafond : RULE_CONFLICT", () => {
    expect(authorRights({ gross: 90000 }).confidence.status).toBe("RULE_CONFLICT");
  });
});

describe("IPP_RENTE_CAPITALISEE / IPP_RENTE_ALIMENTAIRE", () => {
  it("65.000 €, 45 ans, versé le 25/06/2024 : 404,92 (190/366)", () => {
    const r = capitalizedAlimony({ capital: 65000, age: 45, paymentDate: "2024-06-25" }).result;
    expect(r.days).toBe(190);
    expect(r.taxableFirstYear).toBe(404.92);
  });
  it("rente alimentaire imposable à 80 %", () => {
    expect(p("IPP_RENTE_ALIMENTAIRE").taxableShare).toBe(0.8);
  });
});

describe("IPP_SOUS_LOCATION / IPP_AFFICHAGE / IPP_RENTE_VIAGERE", () => {
  it("sous-location 18.000 − 7.800 : 10.200, impôt 3.060", () => {
    expect(subletting({ received: 18000, rentPaid: 7800 }).result).toEqual({ net: 10200, tax: 3060 });
  });
  it("affichage 2.500 € : 712,50", () => {
    expect(advertising({ gross: 2500 }).result.tax).toBe(712.5);
  });
  it("rente viagère 200.000 € dès mars : 5.000", () => {
    expect(lifeAnnuity({ capital: 200000, startMonth: 3 }).result.taxable).toBe(5000);
  });
});

describe("IPP_IMMO_MEUBLE", () => {
  it("studio meublé 500 €/mois : 1.200 déclarés, impôt 360", () => {
    expect(furnishedRental({ monthlyRent: 500 }).result).toMatchObject({ furnitureDeclared: 1200, tax: 360 });
  });
  it("bail ventilé 80/20 : impôt 180", () => {
    expect(furnishedRental({ monthlyRent: 500, furnitureShare: 0.2 }).result.tax).toBe(180);
  });
});

describe("IPP_PRECOMPTE_IMMOBILIER", () => {
  it("Wallonie, RC indexé 1.500, 3.350 centimes : ≈ 647", () => {
    expect(Math.round(propertyWithholding({ indexedRC: 1500, region: "wallonie", additionalCentimes: 3350 }).result.amount)).toBe(647);
  });
  it("centimes additionnels inconnus : info manquante", () => {
    expect(propertyWithholding({ indexedRC: 1500, region: "flandre" }).confidence.status).toBe("MISSING_INFORMATION");
  });
});

describe("IPP_PLUS_VALUE_IMMOBILIERE (conflit travaux)", () => {
  it("bâti vendu après 2 ans : 16,5 %", () => {
    expect(realEstateGain({ salePrice: 300000, purchasePrice: 200000, purchaseDate: "2021-03-10", saleDate: "2024-02-10", built: true }).result).toMatchObject({ years: 2, rate: 0.165, taxable: true });
  });
  it("terrain vendu après 4 ans : 33 %", () => {
    expect(realEstateGain({ salePrice: 150000, purchasePrice: 80000, purchaseDate: "2020-03-23", saleDate: "2024-06-25", built: false }).result.rate).toBe(0.33);
  });
  it("formule : (vente) − (achat + 25 %) × (1 + 5 % × années)", () => {
    expect(realEstateGain({ salePrice: 200000, purchasePrice: 100000, purchaseDate: "2020-01-01", saleDate: "2023-06-01", built: false }).result.gain).toBe(200000 - 125000 * 1.15);
  });
  it("bâti détenu 5 ans : non imposable", () => {
    expect(realEstateGain({ salePrice: 300000, purchasePrice: 200000, purchaseDate: "2018-01-01", saleDate: "2024-01-02", built: true }).result.taxable).toBe(false);
  });
  it("habitation propre : exonérée", () => {
    expect(realEstateGain({ salePrice: 300000, purchasePrice: 200000, purchaseDate: "2022-01-01", saleDate: "2024-01-02", built: true, exempt: "habitation_propre" }).result.tax).toBe(0);
  });
  it("travaux saisis : RULE_CONFLICT", () => {
    expect(realEstateGain({ salePrice: 300000, purchasePrice: 200000, works: 20000, purchaseDate: "2022-01-01", saleDate: "2024-01-02", built: true }).confidence.status).toBe("RULE_CONFLICT");
  });
});

describe("IPP_DIVIDENDE_ETRANGER", () => {
  it("retenue étrangère 20 % : pression 44 %", () => expect(foreignDividendPressure(0.2).result.pressure).toBe(0.44));
  it("retenue étrangère 25 % : pression 47,5 %", () => expect(foreignDividendPressure(0.25).result.pressure).toBe(0.475));
});

describe("IPP_REDUCTION_* (réductions d'impôt)", () => {
  const base = { taxpayerType: "salarie", professionalIncome: 50000 };
  const tax = (red) => ipp({ ...base, reductions: red }).result.incomeTax - ipp({ ...base, reductions: red }).result.reductions;
  const ref = ipp(base).result.incomeTax;
  it("IPP_REDUCTION_EPARGNE_PENSION : 30 % de 1.020 = 306", () => expect(ref - tax({ pensionSavings: 1020 })).toBeCloseTo(306, 2));
  it("IPP_REDUCTION_EPARGNE_PENSION régime majoré : 25 % de 1.310", () => expect(ref - tax({ pensionSavings: 2000, pensionRegime: "raised" })).toBeCloseTo(327.5, 2));
  it("IPP_REDUCTION_LIBERALITES : 45 % à partir de 40 €", () => {
    expect(ref - tax({ donations: 100 })).toBeCloseTo(45, 2);
    expect(ref - tax({ donations: 30 })).toBe(0);
  });
  it("IPP_REDUCTION_VEHICULE_ELECTRIQUE : quadricycle 8.000 € → 1.200", () => expect(ref - tax({ evPrice: 8000, evType: "other" })).toBeCloseTo(1200, 2));
  it("IPP_REDUCTION_GARDE_ENFANTS : paramètres et conflit d'âge", () => {
    expect(p("IPP_REDUCTION_GARDE_ENFANTS").dailyCap).toBe(16.4);
    expect(ruleEngine.conflictsFor("IPP_REDUCTION_GARDE_ENFANTS")[0].id).toBe("CONFLICT_GARDE_ENFANTS_AGE");
  });
  it("IPP_REDUCTION_TITRES_SERVICES : taux régional", () => expect(p("IPP_REDUCTION_TITRES_SERVICES").rates.wallonie).toBe(0.3));
  it("IPP_REDUCTION_STARTERS_CROISSANCE : 45 % micro", () => expect(p("IPP_REDUCTION_STARTERS_CROISSANCE").micro).toBe(0.45));
  it("IPP_REDUCTION_ADOPTION : plafond", () => expect(p("IPP_REDUCTION_ADOPTION").cap).toBe(6530));
  it("les réductions ne rendent pas l'impôt négatif", () => {
    expect(ipp({ taxpayerType: "salarie", professionalIncome: 12000, reductions: { donations: 10000 } }).result.stateTax).toBeGreaterThanOrEqual(0);
  });
});

describe("Paramètres immobiliers et divers (valeurs de référence)", () => {
  it.each([
    ["IPP_RC_INDEXATION", "coefficient", 2.1763],
    ["IPP_IMMO_PRIVE_OU_NON_LOUE", "builtMarkup", 1.4],
    ["IPP_IMMO_LOUE_PRO", "builtChargeRate", 0.4],
    ["IPP_IMMO_IMPRODUCTIVITE", "minDays", 90],
    ["IPP_IMMO_LOYER_SOCIETE_DIRIGEANT", "revaluation", 5.46],
    ["IPP_PRIX_SUBSIDES", "exemption", 4870],
    ["IPP_INDEMNITES_CHERCHEURS", "rate", 0.33],
    ["IPP_ECONOMIE_COLLABORATIVE", "cap", 7460],
    ["IPP_GESTION_NORMALE_PATRIMOINE", "speculativeRate", 0.33],
    ["IPP_PARTICIPATION_IMPORTANTE", "rate", 0.165],
    ["IPP_EXONERATIONS_SALARIE", "ecoVoucherYear", 250],
    ["IPP_DEPLACEMENT_DOMICILE_TRAVAIL", "bikePerKm", 0.35],
    ["IPP_BENEVOLES", "perDay", 41.48],
    ["IPP_TAUX_DISTINCTS_SPORT_HORECA", "sportCap", 23970],
    ["IPP_HEURES_SUPPLEMENTAIRES", "maxHours", 130],
  ])("%s.%s = %s", (id, key, value) => expect(p(id)[key]).toBe(value));
  it.each(["IPP_IMMO_HABITATION_PROPRE", "IPP_IMMO_PRORATA", "IPP_IMMO_ETRANGER"])("%s est définie et sourcée", (id) => {
    expect(ruleEngine.get(id).rule.sourceInternal.length).toBeGreaterThan(0);
  });
});
