import { describe, it, expect } from "vitest";
import { computeVatReturn, invoiceVat, expenseVat, vatDeadline, nextVatDeadline, vatRegime, vatLateInterest, taxableBase, clientListing } from "../engines/vatEngine.js";
import { ruleEngine } from "../core/ruleEngine.js";
import { conflictById } from "../kb/index.js";

const ids = (r) => r.applicableRules.map((x) => x.id);

describe("VAT_DECLARATION_CADRES", () => {
  it("9 cadres, conformes au formulaire", () => expect(ruleEngine.params("VAT_DECLARATION_CADRES").frames).toHaveLength(9));
  it("anomalie de présentation documentée, sans impact chiffré", () => expect(conflictById("ANOMALY_TVA_CADRES").type).toBe("SOURCE_ANOMALY"));
  it("utilisé par chaque déclaration", () => expect(ids(computeVatReturn({ annualTurnover: 1000 }))).toContain("VAT_DECLARATION_CADRES"));
});

describe("VAT_GRILLES_SORTIE / VAT_GRILLES_TAXES_DUES / VAT_GRILLES_DEDUCTIBLES / VAT_GRILLES_SOLDE", () => {
  const r = computeVatReturn({
    invoices: [{ ht: 1000, tauxTva: 21 }, { ht: 500, tauxTva: 6 }, { ht: 300, tauxTva: 12 }, { ht: 200, type: "credit_note" }],
    expenses: [{ ttc: 121, tva: 21 }],
    regularisations: { state: 10, declarant: 5 },
    annualTurnover: 100000,
  }).result;
  it("bases par taux en 01 / 02 / 03, TVA en 54", () => {
    expect(r.grids).toMatchObject({ "01": 500, "02": 300, "03": 1000, "54": 30 + 36 + 210 });
  });
  it("note de crédit délivrée : 49 (base) et 64 (TVA)", () => expect(r.grids).toMatchObject({ "49": 200, "64": 42 }));
  it("achats : 82 et 59 ; régularisations 61 / 62", () => expect(r.grids).toMatchObject({ "82": 100, "59": 21, "61": 10, "62": 5 }));
  it("XX = 54+55+56+57+61+63, YY = 59+62+64, 71 = XX − YY", () => {
    expect(r.grids.XX).toBe(276 + 10);
    expect(r.grids.YY).toBe(21 + 5 + 42);
    expect(r.grids["71"]).toBe(218);
    expect(r.grids["72"]).toBeUndefined();
  });
  it("le solde des grilles égale collectée − récupérable (+ régularisations)", () => expect(r.balance).toBe(round(r.collected - r.deductible + 10 - 5)));
  it("XX = YY : grille 71 à 0,00", () => {
    expect(computeVatReturn({ invoices: [{ ht: 100 }], expenses: [{ ttc: 121, tva: 21 }], annualTurnover: 1000 }).result.grids["71"]).toBe(0);
  });
  it("solde en faveur du déclarant : grille 72 seule", () => {
    const g = computeVatReturn({ invoices: [{ ht: 100 }], expenses: [{ ttc: 12100, tva: 2100 }], annualTurnover: 1000 }).result.grids;
    expect(g["72"]).toBe(2079);
    expect(g["71"]).toBeUndefined();
  });
  it("taux 0 % : opération à régime particulier (00)", () => expect(invoiceVat({ ht: 50, tauxTva: 0 }).result.grid).toEqual({ base: "00", vat: null }));
});
const round = (x) => Math.round(x * 100) / 100;

describe("VAT_GRILLES_ENTREE / VAT_BIEN_INVESTISSEMENT", () => {
  it("bien de plus de 1.000 € HTVA : grille 83", () => {
    const r = expenseVat({ ttc: 1815, tva: 315, categorie: "Ordinateur" });
    expect(r.result.grid.base).toBe("83");
    expect(ids(r)).toContain("VAT_BIEN_INVESTISSEMENT");
  });
  it("chaise de bureau à 350 € : grille 82, pas un investissement", () => expect(expenseVat({ ttc: 423.5, tva: 73.5, categorie: "mobilier" }).result.grid.base).toBe("82"));
  it("marchandises : grille 81", () => expect(expenseVat({ ttc: 121, tva: 21, kind: "goods" }).result.grid.base).toBe("81"));
  it("TVA non déductible d'une dépense pro incluse dans la grille", () => {
    expect(expenseVat({ ttc: 121, tva: 21, categorie: "Repas client" }).result.grid.baseAmount).toBe(121);
  });
  it("part privée exclue de la déclaration", () => expect(expenseVat({ ttc: 121, tva: 21, usagePro: 0.4 }).result.grid.baseAmount).toBe(40));
  it("note de crédit reçue : 85 (base) et 63 (TVA à reverser)", () => {
    const g = computeVatReturn({ expenses: [{ ttc: 121, tva: 21, type: "credit_note" }], annualTurnover: 1000 }).result.grids;
    expect(g).toMatchObject({ "85": 100, "63": 21 });
    expect(g["59"]).toBeUndefined();
  });
  it("période de révision : 5 ans", () => expect(ruleEngine.params("VAT_BIEN_INVESTISSEMENT")).toMatchObject({ unitThresholdHt: 1000, revisionYears: 5, revisionYearsBuilding: 15 }));
});

describe("VAT_ACQUISITION_INTRACOM / VAT_IMPORTATION / VAT_COCONTRACTANT (achats)", () => {
  it("acquisition intracommunautaire : 82 + 86, TVA en 55 et 59, solde nul", () => {
    const r = computeVatReturn({ expenses: [{ ttc: 1000, kind: "intracom_acquisition" }], annualTurnover: 1000 }).result;
    expect(r.grids).toMatchObject({ "82": 1000, "86": 1000, "55": 210, "59": 210 });
    expect(r.balance).toBe(0);
  });
  it("service intracommunautaire reçu : 88 + 55", () => {
    expect(computeVatReturn({ expenses: [{ ttc: 500, kind: "intracom_service" }], annualTurnover: 1000 }).result.grids).toMatchObject({ "88": 500, "55": 105, "59": 105 });
  });
  it("importation avec report : 87 + 57 + 59", () => {
    const r = computeVatReturn({ expenses: [{ ttc: 4552.87, kind: "import_deferred", categorie: "marchandises" }], annualTurnover: 1000 }).result;
    expect(r.grids).toMatchObject({ "87": 4552.87, "57": 956.1, "59": 956.1 });
  });
  it("autoliquidation reçue à 90 % pro : TVA due entière (56), déduction 90 % (59)", () => {
    const r = computeVatReturn({ expenses: [{ ttc: 2000, kind: "reverse_charge", usagePro: 0.9 }], annualTurnover: 1000 }).result;
    expect(r.grids).toMatchObject({ "87": 2000, "56": 420, "59": 378, "82": 1800 });
    expect(r.balance).toBe(42);
  });
});

describe("VAT_LIEU_SERVICES / VAT_LIVRAISON_INTRACOM / VAT_COCONTRACTANT (ventes)", () => {
  it("service à un assujetti européen : grille 44, sans TVA", () => {
    const r = invoiceVat({ ht: 3900, type: "intracom_service", clientVatNumber: "FR12345678901" });
    expect(r.result).toMatchObject({ vat: 0, grid: { base: "44" } });
  });
  it("service européen sans numéro de TVA : avertissement", () => expect(invoiceVat({ ht: 100, type: "intracom_service" }).warnings.join(" ")).toMatch(/numéro de TVA/));
  it("livraison intracommunautaire : grille 46", () => expect(invoiceVat({ ht: 6500, type: "intracom", clientVatNumber: "FI12345678" }).result.grid.base).toBe("46"));
  it("export : grille 47", () => expect(invoiceVat({ ht: 1000, type: "export" }).result.grid.base).toBe("47"));
  it("note de crédit sur opération intracommunautaire : grille 48", () => {
    expect(invoiceVat({ ht: 100, type: "credit_note", original: "intracom" }).result).toMatchObject({ vat: 0, grid: { base: "48", vat: null } });
  });
  it("travaux en autoliquidation : grille 45 et mention obligatoire", () => {
    const r = invoiceVat({ ht: 913, type: "reverse_charge", clientType: "assujetti" });
    expect(r.result).toMatchObject({ vat: 0, grid: { base: "45" } });
    expect(r.warnings.join(" ")).toMatch(/Autoliquidation/);
  });
  it("autoliquidation impossible vers un particulier : TVA facturée, vérification", () => {
    const r = invoiceVat({ ht: 1000, type: "reverse_charge", clientType: "particulier" });
    expect(r.result.vat).toBe(210);
    expect(r.confidence.status).toBe("ACCOUNTANT_REQUIRED");
  });
});

describe("VAT_BASE_IMPOSABLE", () => {
  it("5 portes à 356 €, remise 10 %, emballages perdus 50 €, intérêts exclus : base 1.652 €, TVA 346,92 €", () => {
    const r = taxableBase({ unitPrice: 356, quantity: 5, discountPct: 10, lostPackaging: 50, lateInterest: 27.33 }).result;
    expect(r).toMatchObject({ base: 1652, vat: 346.92, excluded: { lateInterest: 27.33 } });
  });
  it("emballages consignés et débours hors base", () => {
    expect(taxableBase({ unitPrice: 100, depositPackaging: 14, disbursements: 30 }).result.base).toBe(100);
  });
  it("escompte pris : déduit de la base", () => expect(taxableBase({ unitPrice: 1000, cashDiscountPct: 2, cashDiscountTaken: true }).result.base).toBe(980));
  it("escompte non pris : deux bases, RULE_CONFLICT", () => {
    const r = taxableBase({ unitPrice: 1000, cashDiscountPct: 2, cashDiscountTaken: false });
    expect(r.result.variants).toEqual({ withCashDiscount: 980, withoutCashDiscount: 1000 });
    expect(r.result.base).toBe(1000);
    expect(r.conflicts).toContain("CONFLICT_TVA_ESCOMPTE");
  });
});

describe("VAT_TAUX_REDUIT_RENOVATION", () => {
  it("toutes les conditions : 6 %", () => {
    expect(invoiceVat({ ht: 924.44, tauxTva: 6, renovation: { privateHousing: true, buildingAgeYears: 17, finalConsumer: true } }).result.rate).toBe(6);
  });
  it("bâtiment trop récent : 21 %", () => {
    const r = invoiceVat({ ht: 1000, tauxTva: 6, renovation: { privateHousing: true, buildingAgeYears: 3, finalConsumer: true } });
    expect(r.result.rate).toBe(21);
    expect(r.result.grid.base).toBe("03");
  });
  it("bureaux d'un cabinet : pas un logement privé, 21 %", () => {
    expect(invoiceVat({ ht: 4210, tauxTva: 6, renovation: { privateHousing: false, buildingAgeYears: 150, finalConsumer: true } }).result.rate).toBe(21);
  });
  it("conditions inconnues : information manquante", () => {
    expect(invoiceVat({ ht: 1000, tauxTva: 6, renovation: {} }).confidence.status).toBe("MISSING_INFORMATION");
  });
});

describe("VAT_DEDUCTION_EXCLUSIONS", () => {
  it("restaurant : TVA non récupérable", () => expect(expenseVat({ ttc: 187.42, tva: 32.53, categorie: "restaurant" }).result.deductible).toBe(0));
  it("hôtel : TVA non récupérable", () => expect(expenseVat({ ttc: 106, tva: 6, categorie: "Hôtel Bruxelles" }).result.deductible).toBe(0));
  it("exception : repas du personnel en mission", () => expect(expenseVat({ ttc: 121, tva: 21, categorie: "repas", staffOnAssignment: true }).result.deductible).toBe(21));
  it("cadeau de 50 € HTVA : TVA non récupérable", () => expect(expenseVat({ ttc: 60.5, tva: 10.5, categorie: "Cadeau client" }).result.deductible).toBe(0));
  it("cadeau de 40 € HTVA : TVA récupérable", () => expect(expenseVat({ ttc: 48.4, tva: 8.4, categorie: "Cadeau client" }).result.deductible).toBe(8.4));
  it("spiritueux : non récupérable, sauf horeca", () => {
    expect(expenseVat({ ttc: 121, tva: 21, categorie: "whisky" }).result.deductible).toBe(0);
    expect(expenseVat({ ttc: 121, tva: 21, categorie: "whisky", horeca: true }).result.deductible).toBe(21);
  });
  it("écart avec le prototype documenté", () => expect(conflictById("ANOMALY_TVA_RESTAURANT_PROTOTYPE").ruleIds).toContain("VAT_DEDUCTION_EXCLUSIONS"));
});

describe("VAT_VEHICULE_50", () => {
  it("voiture à 80 % pro : 50 % maximum", () => expect(expenseVat({ ttc: 1210, tva: 210, categorie: "voiture", vehicleType: "car", usagePro: 0.8 }).result.deductible).toBe(105));
  it("voiture à 40 % pro : 40 %", () => expect(expenseVat({ ttc: 1210, tva: 210, categorie: "voiture", vehicleType: "car", usagePro: 0.4 }).result.deductible).toBe(84));
  it("camionnette à 90 % pro : 90 %", () => expect(expenseVat({ ttc: 1210, tva: 210, categorie: "véhicule", vehicleType: "van", usagePro: 0.9 }).result.deductible).toBe(189));
  it("taxi : pas de plafond", () => expect(expenseVat({ ttc: 1210, tva: 210, categorie: "voiture", vehicleUse: "taxi" }).result.deductible).toBe(210));
  it("carburant, véhicule inconnu : 50 %, estimation", () => {
    const r = expenseVat({ ttc: 78.4, tva: 13.61, categorie: "Carburant" });
    expect(r.result.deductible).toBe(6.81);
    expect(r.confidence.status).toBe("ESTIMATE");
  });
  it("assujetti mixte à 70 % : 2.000 € + 420 € de TVA → 147 € déductibles, grille en conflit", () => {
    const r = expenseVat({ ttc: 2420, tva: 420, categorie: "voiture", vehicleType: "car", prorata: 0.7 });
    expect(r.result.deductible).toBe(147);
    expect(r.result.grid.baseAmount).toBe(2273);
    expect(r.result.grid.variants).toEqual({ includingExemptShare: 2273, taxedShareOnly: 1547 });
    expect(r.conflicts).toContain("CONFLICT_TVA_GRILLE_PRORATA");
  });
});

describe("VAT_USAGE_MIXTE_FORFAIT / VAT_DELAI_DEDUCTION", () => {
  it("ordinateur à usage mixte : 75 % forfaitaire", () => expect(expenseVat({ ttc: 665.5, tva: 115.5, categorie: "ordinateur", mixedUse: true }).result.deductible).toBe(86.63));
  it("usage mesuré : prioritaire sur le forfait", () => expect(expenseVat({ ttc: 121, tva: 21, mixedUse: true, usagePro: 0.85 }).result.deductible).toBe(17.85));
  it("facture du 15/7/2012 : déductible jusqu'au 31/12/2015", () => expect(expenseVat({ ttc: 121, tva: 21, date: "2012-07-15" }).result.deductibleUntil).toBe("2015-12-31"));
  it("délai dépassé : plus rien à récupérer", () => expect(expenseVat({ ttc: 121, tva: 21, date: "2012-07-15", asOf: "2016-01-05" }).result.deductible).toBe(0));
});

describe("VAT_DELAI_DEPOT / VAT_PERIODICITE (seuils)", () => {
  it("T2 trimestriel : paiement 20 juillet, dépôt reporté au 10 août", () => expect(vatDeadline("2026-05-10").result).toMatchObject({ due: "2026-07-20", filingDue: "2026-08-10" }));
  it("juillet mensuel : paiement 20 août, dépôt 10 septembre", () => {
    expect(vatDeadline("2026-07-03", { periodicity: "mensuelle" }).result).toMatchObject({ due: "2026-08-20", filingDue: "2026-09-10", month: 7 });
  });
  it("échéance un samedi : lundi suivant", () => expect(vatDeadline("2027-02-10", { periodicity: "mensuelle" }).result.due).toBe("2027-03-22"));
  it("T3 : dépôt et paiement le 20 octobre", () => expect(vatDeadline("2026-09-30").result).toMatchObject({ due: "2026-10-20", filingDue: "2026-10-20" }));
  it("400.000 € : trimestrielle", () => expect(computeVatReturn({ annualTurnover: 400000 }).result.periodicity).toBe("trimestrielle"));
  it("600.000 € : mensuelle par prudence, RULE_CONFLICT", () => {
    const r = computeVatReturn({ annualTurnover: 600000 });
    expect(r.result.periodicity).toBe("mensuelle");
    expect(r.conflicts).toContain("CONFLICT_TVA_SEUIL_MENSUEL");
  });
  it("1.200.000 € : mensuelle, sans conflit", () => expect(computeVatReturn({ annualTurnover: 1200000 }).conflicts).not.toContain("CONFLICT_TVA_SEUIL_MENSUEL"));
});

describe("VAT_ACOMPTES", () => {
  it("trimestriel : 1/3 de la grille 71 précédente, le 20 des 2e et 3e mois", () => {
    const r = computeVatReturn({ annualTurnover: 100000, date: "2026-05-10", previousQuarterGrid71: 900 }).result;
    expect(r.advanceSchedule).toEqual([{ due: "2026-05-20", amount: 300 }, { due: "2026-06-22", amount: 300 }]);
  });
  it("sans grille 71 précédente : aucun acompte", () => {
    expect(computeVatReturn({ annualTurnover: 100000, date: "2026-05-10", previousQuarterGrid71: 0 }).result.advanceSchedule).toEqual([]);
  });
  it("mensuel : acompte de décembre en grille 91", () => {
    expect(computeVatReturn({ annualTurnover: 2000000, date: "2026-12-15", decemberAdvance: 1200 }).result.grids["91"]).toBe(1200);
  });
});

describe("VAT_RESTITUTION_CREDIT", () => {
  const credit = (ttc, tva, extra) => computeVatReturn({ expenses: [{ ttc, tva }], annualTurnover: 100000, ...extra }).result.refund;
  it("trimestriel, 2.100 € demandés : remboursable", () => expect(credit(12100, 2100, { date: "2026-05-10", refundRequested: true })).toEqual({ credit: 2100, threshold: 615, eligible: true }));
  it("300 € au 2e trimestre : reporté", () => expect(credit(1815, 315, { date: "2026-05-10", refundRequested: true }).eligible).toBe(false));
  it("300 € au 4e trimestre : seuil de fin d'année 245 €", () => expect(credit(1815, 315, { date: "2026-11-10", refundRequested: true })).toMatchObject({ threshold: 245, eligible: true }));
  it("mensuel : seuil 1.485 €", () => {
    const r = computeVatReturn({ expenses: [{ ttc: 12100, tva: 2100 }], annualTurnover: 2000000, date: "2026-05-10", refundRequested: true }).result.refund;
    expect(r.threshold).toBe(1485);
  });
  it("demande non précisée : avertissement", () => {
    expect(computeVatReturn({ expenses: [{ ttc: 12100, tva: 2100 }], annualTurnover: 1000 }).warnings.join(" ")).toMatch(/demande de restitution/);
  });
});

describe("VAT_INTERETS_RETARD", () => {
  it("1.234 € pendant 2,2 mois : base 1.230, 3 mois × 9,84 €", () => expect(vatLateInterest(1234, 2.2).result).toEqual({ base: 1230, monthly: 9.84, months: 3, total: 29.52 }));
  it("intérêt mensuel sous 2,50 € : non réclamé", () => expect(vatLateInterest(300, 1).result.total).toBe(0));
});

describe("VAT_REGIMES_ASSUJETTIS / VAT_FRANCHISE / régime forfaitaire", () => {
  it("médecin : assujetti exonéré, pas de déclaration", () => expect(vatRegime({ activity: "Médecin généraliste", annualTurnover: 90000 }).result).toMatchObject({ regime: "exonere", filesReturns: false }));
  it("franchise sous 25.000 € : mention obligatoire", () => {
    const r = vatRegime({ annualTurnover: 20000, franchiseOpted: true }).result;
    expect(r).toMatchObject({ regime: "franchise", chargesVat: false, deductsVat: false });
    expect(r.invoiceMention).toMatch(/franchise/);
  });
  it("franchise au-delà de 25.000 € : régime normal", () => expect(vatRegime({ annualTurnover: 30000, franchiseOpted: true }).result.regime).toBe("normal"));
  it("seuil de franchise daté (ancien montant documenté)", () => {
    expect(ruleEngine.params("VAT_FRANCHISE")).toMatchObject({ threshold: 25000, thresholdBefore20140401: 5580 });
    expect(conflictById("ANOMALY_TVA_FRANCHISE_SEUIL")).toBeTruthy();
  });
  it("forfait à 600.000 € : RULE_CONFLICT", () => expect(vatRegime({ annualTurnover: 600000, forfaitActivity: true }).conflicts).toContain("CONFLICT_TVA_FORFAIT_PLAFOND"));
  it("forfait à 800.000 € : exclu", () => expect(vatRegime({ annualTurnover: 800000, forfaitActivity: true }).result.regime).toBe("normal"));
  it("chiffre d'affaires inconnu : information manquante", () => expect(vatRegime({}).confidence.status).toBe("MISSING_INFORMATION"));
});

describe("Listing clients (seuil)", () => {
  it("client sous 250 € HTVA exclu ; listing « néant »", () => {
    const r = clientListing([{ client: "B", numeroEntreprise: "BE0123.456.789", ht: 200 }], 2026).result;
    expect(r.clients).toEqual([]);
    expect(r.nil).toBe(true);
  });
});

describe("Règles documentées sans calcul automatique", () => {
  it("VAT_EXIGIBILITE_FACTURATION : facture au plus tard le 15 du mois suivant", () => expect(ruleEngine.params("VAT_EXIGIBILITE_FACTURATION").invoiceDueDay).toBe(15));
  it("VAT_OPERATIONS_HORS_TVA : cession de fonds de commerce hors TVA", () => expect(ruleEngine.get("VAT_OPERATIONS_HORS_TVA").rule.rule).toMatch(/fonds de commerce/));
  it("VAT_PRELEVEMENTS : prélèvement privé taxé", () => expect(ruleEngine.get("VAT_PRELEVEMENTS").rule.rule).toMatch(/prélevé/));
  it("VAT_REGIME_MARGE : TVA sur la marge", () => expect(ruleEngine.get("VAT_REGIME_MARGE").rule.calculation.formula).toMatch(/marge/));
  it("VAT_CONSERVATION : 7 ans, rattaché au conflit de durée", () => {
    expect(ruleEngine.params("VAT_CONSERVATION").years).toBe(7);
    expect(conflictById("CONFLICT_CONSERVATION_DUREE").ruleIds).toContain("VAT_CONSERVATION");
  });
});

describe("prochaine déclaration à déposer", () => {
  it("début de trimestre : la déclaration du trimestre écoulé reste due", () => {
    expect(nextVatDeadline("2026-10-01").result).toMatchObject({ quarter: "T3", due: "2026-10-20" });
    expect(nextVatDeadline("2026-10-20").result.quarter).toBe("T3");
    expect(nextVatDeadline("2026-10-21").result).toMatchObject({ quarter: "T4", due: "2027-01-20" });
  });
  it("T2 : dépôt reporté en été, la déclaration reste à faire en juillet", () => {
    expect(nextVatDeadline("2026-07-25").result.quarter).toBe("T2");
  });
});
