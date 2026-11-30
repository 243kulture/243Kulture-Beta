import { describe, test, expect } from "vitest";
import { computeDashboard } from "../taxEngine.js";
import { advise } from "../advisorEngine.js";
import { checkDocument } from "../jovataxCheck.js";
import { createProfile, setField } from "../profile.js";
import { respond, createChatState } from "../chat/chatbot.js";

const TODAY = "2026-10-01";
const facture = (id, date, ht, tva = 21) => ({ id, client: "Client SA", date, echeance: date, ht, tva, statut: "payée", numeroEntreprise: "BE0456.789.123" });
const depense = (id, date, marchand, note, ttc, tva) => ({ id, date, marchand, note, ttc, tva });
const dash = (factures, depenses, values = {}) =>
  computeDashboard({ factures, depenses, cashStart: 4000, profile: createProfile({ "activity.taxpayerType": "independant", ...values }), today: TODAY });

const LEAK = /\b(cours|professeur|prof\.|syllabus|pdf|formulaire-625|grille-tva|slide|chapitre)\b/i;

describe("personas bêta", () => {
  test("A · indépendant personne physique, profil minimal : chiffres finis, statut non confirmé, questions posées", () => {
    const d = dash([facture("F-1", "2026-09-10", 2000)], [depense("D-1", "2026-09-12", "Proximus", "Abonnement pro", 60.5, 10.5)]);
    for (const k of ["aToi", "tva", "cotis", "impots"]) expect(Number.isFinite(d.result[k])).toBe(true);
    expect(d.confidence.status).not.toBe("CONFIRMED");
    expect(d.missingInformation.length).toBeGreaterThan(0);
  });

  test("B · assujetti TVA : grilles cohérentes, grille 71 = TVA due − TVA déductible", () => {
    const d = dash([facture("F-1", "2026-09-10", 1000)], [depense("D-1", "2026-09-12", "Coolblue", "Écran", 121, 21)], { "vat.regime": "normal" });
    const g = d.result.analysis.vat.grids;
    expect(g["03"]).toBe(1000);
    expect(g["54"]).toBe(210);
    expect(g["59"]).toBe(21);
    expect(g["71"]).toBe(189);
    expect(d.result.tva).toBe(189);
  });

  test("C · dépenses supérieures aux revenus : aucune provision négative", () => {
    const d = dash([facture("F-1", "2026-09-10", 500)], [depense("D-1", "2026-09-12", "MediaMarkt", "Ordinateur", 3630, 630)]);
    expect(d.result.impots).toBeGreaterThanOrEqual(0);
    expect(d.result.cotis).toBeGreaterThanOrEqual(0);
    expect(d.result.tva).toBeGreaterThanOrEqual(0);
  });

  test("D · peu de dépenses : impôt et cotisations positifs", () => {
    const d = dash([facture("F-1", "2026-07-10", 6000), facture("F-2", "2026-09-10", 6000)], []);
    expect(d.result.impots).toBeGreaterThan(0);
    expect(d.result.cotis).toBeGreaterThan(0);
  });

  test("E · Premium : conseils complets, l'offre gratuite en masque une partie", () => {
    const d = dash([facture("F-1", "2026-09-10", 5000)], []);
    const args = { dashboard: d, factures: [], depenses: [], profile: createProfile({ "activity.taxpayerType": "independant" }) };
    const premium = advise({ ...args, plan: "premium" });
    const gratuit = advise({ ...args, plan: "essentiel" });
    expect(premium.result.hiddenForPlan).toBe(0);
    expect(premium.result.items.length).toBeGreaterThanOrEqual(gratuit.result.items.length);
  });

  test("F · cas à faire valider : carburant (règle en conflit) et ticket à TVA incohérente", () => {
    const d = dash([facture("F-1", "2026-09-10", 3000)], [depense("D-1", "2026-09-12", "TotalEnergies", "Carburant", 80, 13.88)]);
    expect(["ESTIMATE", "RULE_CONFLICT", "ACCOUNTANT_REQUIRED", "INCOMPLETE"]).toContain(d.confidence.status);
    const c = checkDocument({ marchand: "Brico", ttc: 100, tva: 40, date: TODAY }, { existing: [] });
    expect(c.confidence.status).toBe("ACCOUNTANT_REQUIRED");
  });

  test("franchisé TVA : pas de déclaration ni de TVA à reverser", () => {
    const d = dash([facture("F-1", "2026-09-10", 1000, 0)], [], { "vat.regime": "franchise" });
    expect(d.result.tva).toBe(0);
    expect(d.result.analysis.vat.grids).toBeNull();
  });
});

describe("cerveau fiscal · vraies questions", () => {
  const profile = setField(createProfile({}), "activity.taxpayerType", "independant");
  const ask = (q, plan = "essentiel") => respond(q, createChatState({ profile, plan })).reply;
  const QUESTIONS = [
    "Je fais 60000 € de chiffre d'affaires et 10000 € de frais, combien je vais payer d'impôt ?",
    "Est-ce que mon restaurant avec un client est déductible ?",
    "Quand dois-je payer ma TVA ?",
    "Et si j'achète un ordinateur à 2000 € ?",
    "Pourquoi ?",
    "Je suis marié",
  ];

  test.each(QUESTIONS)("« %s » : réponse sans fuite de source interne", (q) => {
    const r = ask(q);
    expect(r.text.length).toBeGreaterThan(0);
    expect(r.text).not.toMatch(LEAK);
  });

  test("estimation chiffrée : statut de confiance toujours présent", () => {
    const r = ask(QUESTIONS[0]);
    expect(r.confidence?.status).toBeTruthy();
    expect(r.text).toMatch(/€/);
  });

  test("simulation réservée à Premium, chiffrée en Premium", () => {
    expect(ask(QUESTIONS[3]).premiumRequired).toBe(true);
    const r = ask(QUESTIONS[3], "premium");
    expect(r.premiumRequired).toBeFalsy();
    expect(r.text).toMatch(/€/);
  });

  test("changement de situation familiale : confirmation demandée avant action", () => {
    const r = ask(QUESTIONS[5]);
    expect(r.pendingAction).toBeTruthy();
  });
});
