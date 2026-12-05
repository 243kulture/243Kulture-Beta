import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { KNOWLEDGE_BASE, CONFLICTS } from "../kb/index.js";
import { ruleEngine, validateRule, RuleEngine, DOMAINS } from "../core/ruleEngine.js";
import { defineRule } from "../kb/rule.js";
import { STATUS, STATUS_MESSAGES, ConfidenceTracker } from "../core/confidence.js";
import { computeIPP } from "../engines/ippEngine.js";
import { getTrace, clearAuditLog, getAuditLog } from "../core/trace.js";

const here = dirname(fileURLToPath(import.meta.url));

describe("Base de connaissances", () => {
  it("toutes les règles sont valides", () => expect(ruleEngine.errors).toEqual([]));
  it("identifiants uniques par année", () => {
    const keys = KNOWLEDGE_BASE.map((r) => `${r.id}@${r.taxYear}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("chaque domaine est couvert", () => {
    DOMAINS.forEach((d) => expect(KNOWLEDGE_BASE.some((r) => r.domain === d)).toBe(true));
  });
  it("chaque règle est testée dans le fichier qu'elle déclare", () => {
    const cache = {};
    const missing = KNOWLEDGE_BASE.flatMap((r) => r.tests.filter((f) => {
      cache[f] ??= readFileSync(join(here, f), "utf8");
      return !cache[f].includes(r.id);
    }).map((f) => `${r.id} → ${f}`));
    expect(missing).toEqual([]);
  });
  it("chaque conflit référence des règles existantes et reste à vérifier", () => {
    CONFLICTS.forEach((c) => {
      c.ruleIds.forEach((id) => expect(() => ruleEngine.get(id)).not.toThrow());
      expect(c.status).toBe("A_VERIFIER");
      expect(c.ruleA.source.doc).toBeTruthy();
      expect(c.ruleB.source.doc).toBeTruthy();
    });
  });
  it("une règle faible sans vérification est refusée", () => {
    const bad = defineRule({ id: "X", domain: "VAT", category: "x", rule: "x", confidence: "LOW", sourceInternal: [{ doc: "APP" }], tests: ["x"] });
    expect(validateRule(bad).join(" ")).toMatch(/vérification/);
  });
  it("une règle sans provenance ni test est refusée", () => {
    const bad = defineRule({ id: "Y", domain: "VAT", category: "x", rule: "x", sourceInternal: [], tests: [] });
    expect(validateRule(bad)).toHaveLength(2);
  });
});

describe("Rule Engine versionné", () => {
  const v2025 = defineRule({ id: "T_RATE", domain: "TAX", category: "t", rule: "t", taxYear: 2025, calculation: { formula: "", params: { rate: 1 } }, sourceInternal: [{ doc: "APP" }], tests: ["kb.test.js"] });
  const v2026 = defineRule({ ...v2025, taxYear: 2026, calculation: { formula: "", params: { rate: 2 } } });
  const engine = new RuleEngine([v2025, v2026]);
  it("version exacte", () => expect(engine.params("T_RATE", { taxYear: 2025 }).rate).toBe(1));
  it("année future : dernière version, non exacte", () => expect(engine.get("T_RATE", { taxYear: 2028 })).toMatchObject({ exact: false, rule: { taxYear: 2026 } }));
  it("année antérieure : plus ancienne version", () => expect(engine.get("T_RATE", { taxYear: 2020 }).rule.taxYear).toBe(2025));
  it("règle inconnue : erreur", () => expect(() => engine.get("NOPE")).toThrow());
  it("filtre par profil", () => {
    expect(ruleEngine.applicable({ domain: "IPP", taxpayerType: "dirigeant" }).map((r) => r.id)).not.toContain("IPP_FORFAIT_SALARIE");
  });
  it("période de validité", () => expect(ruleEngine.get("IPP_BAREME_PROGRESSIF").rule).toMatchObject({ validFrom: "2024-01-01", validUntil: "2024-12-31" }));
});

describe("Statuts de confiance", () => {
  it("messages fixes", () => {
    expect(STATUS_MESSAGES.RULE_CONFLICT).toBe("Jovatax ne peut pas confirmer ce traitement automatiquement.");
    expect(Object.keys(STATUS)).toHaveLength(5);
  });
  it("le statut le plus grave l'emporte", () => {
    const t = new ConfidenceTracker().raise("ESTIMATE", "a").raise("RULE_CONFLICT", "b").raise("MISSING_INFORMATION", "c");
    expect(t.status).toBe("RULE_CONFLICT");
    expect(t.reasons).toHaveLength(3);
  });
});

describe("Trace interne", () => {
  it("calculationId → profil → règles → moteur → entrées → étapes → résultat → confiance", () => {
    clearAuditLog();
    const res = computeIPP({ taxpayerType: "salarie", professionalIncome: 17000, communalRate: 0 }, { profile: { "activity.taxpayerType": { value: "salarie" } } });
    const trace = getTrace(res.traceId);
    expect(trace).toMatchObject({ engine: "IPPEngine", inputs: { professionalIncome: 17000 } });
    expect(trace.profileData["activity.taxpayerType"].value).toBe("salarie");
    expect(trace.rulesUsed).toContain("IPP_BAREME_PROGRESSIF");
    expect(trace.steps.length).toBeGreaterThan(3);
    expect(trace.result.baseTax).toBe(2975);
    expect(trace.confidence.status).toBeTruthy();
  });
  it("journal borné", () => {
    for (let i = 0; i < 250; i++) computeIPP({ taxpayerType: "salarie", professionalIncome: i, communalRate: 0 });
    expect(getAuditLog().length).toBeLessThanOrEqual(200);
  });
});
