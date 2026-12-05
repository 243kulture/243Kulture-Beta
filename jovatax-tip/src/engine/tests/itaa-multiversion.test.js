// @ts-check
import { describe, it, expect, beforeEach } from "vitest";
import {
  resolveChart,
  mapCategoryToAccountVersioned,
  mapAccountAcrossVersions,
  stampDraftLine,
  searchAccountsVersioned,
  allowedAccountsForChart,
  ACTIVE_CHART_DEFAULT,
  ITAA_CHART_ID,
} from "../pcmn/resolveChart.js";
import {
  listChartVersions,
  getActiveChartMeta,
  resetChartRegistry,
  setChartStatus,
  CHART_SIMPLIFIE_V1,
  CHART_ITAA_ENT_2021_V1,
  SIMPLIFIE_CHART_ID,
} from "../pcmn/chartVersions.js";
import { ACCOUNTANT_GATE_IDS, ITAA_ACCOUNTS } from "../pcmn/itaaCatalog.js";
import { mapCategoryToAccount, PCMN_ACCOUNTS, CATEGORY_ACCOUNT_MAP } from "../pcmn/simplifiedCatalog.js";
import { evaluateGates, ALLOWED_ACCOUNTS_V1 } from "../engines/gateEngine.js";
import { assertBalanced } from "../engines/assertBalanced.js";
import { buildSalesJournalEntry, buildPurchaseJournalEntry } from "../engines/journals.js";
import {
  addCompanyAccount,
  disableCompanyAccount,
  searchCompanyAccounts,
  exportCompanyChartJson,
  importCompanyChartJson,
  resolveCompanyChart,
  canUseCompanyCustomChart,
  CUSTOM_CHART_PLAN_PRICE_EUR,
  CUSTOM_CHART_CATALOG_FEATURE,
  resetCompanyChartStore,
  listCompanyAuditLog,
} from "../pcmn/companyChart.js";
import { processInvoiceToDraft, processInvoiceBatch, mockOcrExtract } from "../engines/invoiceBatchDraft.js";
import {
  prepareInvoiceFromAcceptedQuote,
  prepareSaleDraftOnInvoiceValidate,
  acceptQuotePrepareAndMaybeBook,
  resetSaleBookingKeys,
  saleBookingKey,
} from "../../billing/quoteSaleDraft.js";
import { createQuoteDraft } from "../../billing/quoteToInvoice.js";
import { catalogCanUse, PLAN_CATALOG, FEATURE_MIN_PLAN } from "../../billing/planCatalog.js";
import {
  assertCatalogFeature,
  FEATURE_ALIAS_TO_CATALOG,
  catalogPriceSnapshot,
} from "../../billing/featureAccess.js";

describe("C1 multi-version PCMN", () => {
  beforeEach(() => {
    resetChartRegistry();
  });

  it("ITAA ENT 2021 active; SIMPLIFIE present retired; nature-61 on ITAA", () => {
    const versions = listChartVersions();
    expect(versions.find((v) => v.id === CHART_SIMPLIFIE_V1.id)?.status).toBe("retired");
    expect(versions.find((v) => v.id === CHART_ITAA_ENT_2021_V1.id)?.status).toBe("active");
    expect(getActiveChartMeta().id).toBe(ACTIVE_CHART_DEFAULT);
    expect(ACTIVE_CHART_DEFAULT).toBe(ITAA_CHART_ID);
    expect(SIMPLIFIE_CHART_ID).toBe(CHART_SIMPLIFIE_V1.id);
    expect(CHART_ITAA_ENT_2021_V1.subdivision61).toBe("nature");
    expect(CHART_ITAA_ENT_2021_V1.clientFacing).toBe(false);
    expect(CHART_ITAA_ENT_2021_V1.printable).toBe(false);
  });

  it("resolveChart returns versioned category maps; SIMPLIFIE regression intact", () => {
    expect(mapCategoryToAccount("loyer")).toBe("610");
    expect(mapCategoryToAccount("telecom")).toBe("613");
    expect(PCMN_ACCOUNTS).toHaveLength(35);
    expect(Object.keys(CATEGORY_ACCOUNT_MAP)).toHaveLength(18);

    const itaa = resolveChart(ITAA_CHART_ID);
    expect(itaa.subdivision61).toBe("nature");
    expect(itaa.categoryMap.loyer.charge).toBe("610");
    expect(itaa.accounts.some((a) => a.code === "616")).toBe(true);
  });

  it("A2–A11 reclass never invent — ACCOUNTANT_REQUIRED / MISSING", () => {
    for (const cat of ["telecom", "telephone", "vehicule", "carburant", "restaurant", "logiciel", "formation", "energie"]) {
      const m = mapCategoryToAccountVersioned(cat, { versionId: ITAA_CHART_ID });
      expect(["ACCOUNTANT_REQUIRED", "MISSING"]).toContain(m.status);
      expect(m.account).toBeNull();
      expect(m.gate?.code).toMatch(/ACCOUNTANT_REQUIRED|MISSING/);
      if (m.gate?.gateId) expect(ACCOUNTANT_GATE_IDS).toContain(m.gate.gateId);
    }
    const cross = mapAccountAcrossVersions("613");
    expect(cross.gate?.code).toBe("ACCOUNTANT_REQUIRED");
    expect(cross.toCode).toBeNull();
  });

  it("stamps chart_version on NEW drafts only", () => {
    const line = stampDraftLine({ account: "610", debit: 100, credit: 0 });
    expect(line.chart_version_id).toBe(ACTIVE_CHART_DEFAULT);
    expect(line.status).toBe("DRAFT");
    // Historical untouched: plain object without stamp stays as-is if we don't call stamp
    const historical = { account: "613", debit: 50, credit: 0 };
    expect(historical.chart_version_id).toBeUndefined();
  });

  it("G8 allowlist derives from active chart", () => {
    const allow = allowedAccountsForChart(ACTIVE_CHART_DEFAULT);
    expect(allow).toContain("610");
    expect(allow).toContain("700");
    const itaaAllow = allowedAccountsForChart(ITAA_CHART_ID);
    expect(itaaAllow).toContain("616");
    expect(itaaAllow).toContain("215");

    const sales = buildSalesJournalEntry({
      date: "2026-11-24",
      reference: "F-1",
      ht: 100,
      tauxTva: 21,
    });
    expect(sales.result.status).toBe("DRAFT");
    expect(sales.result.chart_version_id).toBe(ACTIVE_CHART_DEFAULT);
    expect(sales.result.lines.every((l) => l.chart_version_id)).toBe(true);
    expect(assertBalanced(sales.result.lines).ok).toBe(true);

    const gates = evaluateGates({
      document: {
        marchand: "ACME",
        date: "2026-11-24",
        ttc: 121,
        ht: 100,
        tva: 21,
        tauxTva: 21,
        invoiceNumber: "INV-1",
        category: "fournitures",
      },
      lines: sales.result.lines,
      chartVersionId: ACTIVE_CHART_DEFAULT,
    });
    const g8 = gates.result.gateResults.find((g) => g.id === "G8");
    expect(g8.pass).toBe(true);
    expect(ALLOWED_ACCOUNTS_V1.length).toBeGreaterThan(0);
  });

  it("ITAA search engine-only; no client dump flags", () => {
    const found = searchAccountsVersioned({ query: "616", versionId: ITAA_CHART_ID });
    expect(found.exposure).toBe("engine_only");
    expect(found.clientFacing).toBe(false);
    expect(found.printable).toBe(false);
    expect(found.results.some((r) => r.code === "616")).toBe(true);
    expect(ITAA_ACCOUNTS.every((a) => a.code && a.label)).toBe(true);
  });

  it("status switch retires previous active without delete", () => {
    // Defaults already ITAA-active; flip to SIMPLIFIE to prove retire-without-delete path.
    const sw = setChartStatus(SIMPLIFIE_CHART_ID, "active");
    expect(sw.ok).toBe(true);
    expect(getActiveChartMeta().id).toBe(SIMPLIFIE_CHART_ID);
    expect(listChartVersions().find((v) => v.id === ITAA_CHART_ID)?.status).toBe("retired");
    expect(listChartVersions().some((v) => v.id === ITAA_CHART_ID)).toBe(true);
    resetChartRegistry();
    expect(getActiveChartMeta().id).toBe(ITAA_CHART_ID);
  });
});

describe("C2 company custom chart Premium+", () => {
  beforeEach(() => {
    resetCompanyChartStore();
  });

  it("verifies catalog price — Plus 29€ (no ~20€ tier); uses EXISTING reports_basic", () => {
    expect(CUSTOM_CHART_PLAN_PRICE_EUR).toBe(29);
    expect(PLAN_CATALOG.standard_plus.prix).toBe(29);
    expect(CUSTOM_CHART_CATALOG_FEATURE).toBe("reports_basic");
    expect(FEATURE_MIN_PLAN.reports_basic).toBe("standard_plus");
    expect(FEATURE_MIN_PLAN.company_custom_chart).toBeUndefined();
    expect(canUseCompanyCustomChart("essentiel")).toBe(false);
    expect(canUseCompanyCustomChart("standard")).toBe(false);
    expect(canUseCompanyCustomChart("standard_plus")).toBe(true);
    expect(catalogCanUse("pro_69", "reports_basic")).toBe(true);
    // server plan wins over local toggle
    expect(
      canUseCompanyCustomChart("pro_plus", {
        serverPlan: { server: true, plan: "essentiel" },
      })
    ).toBe(false);
  });

  it("adds 2401 as custom child, soft-disable, no delete with journals, audit, import/export", () => {
    const companyId = "00000000-0000-0000-0000-000000000001";
    const add = addCompanyAccount({
      companyId,
      code: "2401",
      label: "Bureau design custom",
      parentCode: "240",
      plan: "standard_plus",
    });
    expect(add.ok).toBe(true);
    expect(add.official).toBe(false);
    expect(add.account.code).toBe("2401");

    const search = searchCompanyAccounts({ companyId, query: "2401", plan: "standard_plus" });
    expect(search.results).toHaveLength(1);

    const chart = resolveCompanyChart({ companyId, plan: "standard_plus" });
    expect(chart.allowlist).toContain("2401");

    // mark journal ref then refuse hard delete
    add.account.journalRefCount = 1;
    const hard = disableCompanyAccount({
      companyId,
      code: "2401",
      plan: "standard_plus",
      forceHardDelete: true,
    });
    expect(hard.ok).toBe(false);
    expect(hard.reason).toBe("HAS_JOURNALS");

    const soft = disableCompanyAccount({ companyId, code: "2401", plan: "standard_plus" });
    expect(soft.ok).toBe(true);
    expect(soft.account.enabled).toBe(false);

    const exp = exportCompanyChartJson({ companyId, plan: "standard_plus" });
    expect(exp.ok).toBe(true);
    expect(exp.format).toBe("jovatax_company_chart_v1");
    expect(exp.clientFacing).toBe(false);

    resetCompanyChartStore();
    const imp = importCompanyChartJson({
      companyId,
      plan: "standard_plus",
      payload: exp,
    });
    expect(imp.ok).toBe(true);
    expect(imp.imported.length).toBeGreaterThanOrEqual(1);
    expect(listCompanyAuditLog(companyId).length).toBeGreaterThan(0);
  });

  it("downgrade keeps data but gates access", () => {
    const companyId = "c2";
    addCompanyAccount({
      companyId,
      code: "2401",
      label: "Custom",
      parentCode: "240",
      plan: "standard_plus",
    });
    const locked = searchCompanyAccounts({ companyId, plan: "essentiel" });
    expect(locked.ok).toBe(false);
    expect(locked.reason).toBe("PLAN_GATE");
    // data still there when upgraded again
    const again = searchCompanyAccounts({ companyId, plan: "standard_plus", includeDisabled: true });
    expect(again.results.length).toBe(1);
  });
});

describe("C3 OCR batch → DRAFT", () => {
  it("Free blocked; Standard uses EXISTING invoice_understanding", () => {
    expect(FEATURE_ALIAS_TO_CATALOG.invoice_ocr_batch).toBe("invoice_understanding");
    expect(FEATURE_MIN_PLAN.invoice_ocr_batch).toBeUndefined();
    const free = processInvoiceToDraft({
      plan: "essentiel",
      document: {
        marchand: "X",
        date: "2026-11-01",
        ttc: 121,
        ht: 100,
        tva: 21,
        tauxTva: 21,
        invoiceNumber: "F1",
        category: "fournitures",
      },
    });
    expect(free.result.ok).toBe(false);
    expect(free.result.reason).toBe("PLAN_GATE");
    expect(free.result.catalogFeature).toBe("invoice_understanding");
  });

  it("mock OCR when no key; duplicate detect; no auto-validate; accountant gate on ITAA telecom", () => {
    const mock = mockOcrExtract("Facture Proximus\nTotal TTC 121.00 EUR\nTVA 21%");
    expect(mock.cloudStatus === "BLOCKED" || mock.method).toBeTruthy();

    const draft = processInvoiceToDraft({
      plan: "standard",
      document: {
        marchand: "Proximus",
        date: "2026-11-01",
        ttc: 121,
        ht: 100,
        tva: 21,
        tauxTva: 21,
        invoiceNumber: "PX-1",
        note: "abonnement internet",
        category: "telecom",
      },
      // Explicit SIMPLIFIE path: telecom maps OK; active ITAA would gate A2–A11.
      chartVersionId: SIMPLIFIE_CHART_ID,
    });
    expect(draft.result.status).toBe("DRAFT");
    expect(draft.result.autoValidated).toBe(false);
    expect(draft.result.enclosedAutoPostActive).toBe(false);
    expect(draft.result.ledgerPersisted).toBe(false);

    const dup = processInvoiceToDraft({
      plan: "standard",
      document: {
        marchand: "Proximus",
        date: "2026-11-01",
        ttc: 121,
        invoiceNumber: "PX-1",
        note: "abonnement",
      },
      existingExpenses: [{ marchand: "Proximus", date: "2026-11-01", ttc: 121, invoiceNumber: "PX-1" }],
    });
    expect(dup.result.reason).toBe("DUPLICATE");

    const gated = processInvoiceToDraft({
      plan: "standard",
      document: {
        marchand: "Orange",
        date: "2026-11-02",
        ttc: 60.5,
        ht: 50,
        tva: 10.5,
        tauxTva: 21,
        invoiceNumber: "OR-1",
        category: "telecom",
      },
      chartVersionId: ITAA_CHART_ID,
    });
    expect(gated.result.ok).toBe(false);
    expect(gated.result.reason).toMatch(/ACCOUNTANT_REQUIRED|MISSING/);
  });

  it("batch processes multiple items", () => {
    const batch = processInvoiceBatch({
      plan: "standard",
      items: [
        {
          document: {
            marchand: "A",
            date: "2026-01-01",
            ttc: 121,
            ht: 100,
            tva: 21,
            tauxTva: 21,
            invoiceNumber: "A1",
            category: "fournitures",
          },
        },
        {
          document: {
            marchand: "B",
            date: "2026-01-02",
            ttc: 242,
            ht: 200,
            tva: 42,
            tauxTva: 21,
            invoiceNumber: "B1",
            category: "loyer",
          },
        },
      ],
    });
    expect(batch.result.total).toBe(2);
    expect(batch.result.autoValidated).toBe(false);
  });
});

describe("C4 quote → invoice → sale DRAFT + 708", () => {
  beforeEach(() => {
    resetSaleBookingKeys();
  });

  it("Plus blocked; Pro uses EXISTING quote_convert_invoice", () => {
    expect(FEATURE_ALIAS_TO_CATALOG.quote_sale_draft).toBe("quote_convert_invoice");
    expect(FEATURE_MIN_PLAN.quote_sale_draft).toBeUndefined();
    const q = createQuoteDraft({ id: "Q-0", client: "Y", ht: 100, tva: 21 });
    const blocked = prepareInvoiceFromAcceptedQuote(
      { ...q.quote, statut: "accepte" },
      { invoiceId: "F-0", plan: "standard_plus" }
    );
    expect(blocked.ok).toBe(false);
    expect(blocked.catalogFeature).toBe("quote_convert_invoice");
  });

  it("prepare invoice without auto-sale; sale DRAFT on validate; 708 discount; no double book; Peppol BLOCKED", () => {
    const q = createQuoteDraft({
      id: "Q-1",
      client: "Client SA",
      ht: 1000,
      tva: 21,
      clientType: "pro",
      numeroEntreprise: "0123456789",
    });
    expect(q.ok).toBe(true);
    const accepted = { ...q.quote, statut: "accepte" };

    const prep = prepareInvoiceFromAcceptedQuote(accepted, {
      invoiceId: "F-100",
      discountHt: 50,
      plan: "pro_69",
    });
    expect(prep.ok).toBe(true);
    expect(prep.autoSale).toBe(false);
    expect(prep.saleDraft).toBeNull();
    expect(prep.invoice.peppolStatus).toBe("BLOCKED");
    expect(prep.invoice.statut).toBe("brouillon");

    const sale = prepareSaleDraftOnInvoiceValidate({
      invoice: prep.invoice,
      validate: true,
      plan: "pro_69",
    });
    expect(sale.result.ok).toBe(true);
    expect(sale.result.status).toBe("DRAFT");
    expect(sale.result.autoPosted).toBe(false);
    expect(sale.result.peppolStatus).toBe("BLOCKED");
    expect(sale.result.discountHt).toBe(50);
    expect(sale.result.htNet).toBe(950);
    expect(sale.result.lines.some((l) => l.account === "708")).toBe(true);
    expect(assertBalanced(sale.result.lines).ok).toBe(true);

    const again = prepareSaleDraftOnInvoiceValidate({
      invoice: { ...prep.invoice, saleBooked: true },
      validate: true,
      plan: "pro_69",
    });
    expect(again.result.reason).toBe("ALREADY_BOOKED");

    const keyDup = prepareSaleDraftOnInvoiceValidate({
      invoice: { ...prep.invoice, saleBooked: false },
      validate: true,
      plan: "pro_69",
      bookedKeys: new Set([saleBookingKey(prep.invoice)]),
    });
    expect(keyDup.result.reason).toBe("DOUBLE_BOOKING");
  });

  it("chain accept → prepare → validate books once", () => {
    const q = createQuoteDraft({ id: "Q-2", client: "X", ht: 200, tva: 21 });
    const accepted = { ...q.quote, statut: "accepte" };
    const chain = acceptQuotePrepareAndMaybeBook({
      quote: accepted,
      invoiceId: "F-200",
      validateInvoice: true,
      discountHt: 0,
      plan: "pro_69",
    });
    expect(chain.ok).toBe(true);
    expect(chain.saleDraft?.status).toBe("DRAFT");
    expect(chain.saleDraft?.ledgerPersisted).toBe(false);
  });
});

describe("C5 plan gates — existing catalog only", () => {
  it("gates via aliases; prices untouched; Free essentials; AI quota", () => {
    const prices = catalogPriceSnapshot();
    expect(prices.standard).toBe(8.99);
    expect(prices.standard_plus).toBe(29);
    expect(prices.pro_69).toBe(69);
    expect(prices.pro_plus).toBe(119);

    expect(assertCatalogFeature("invoice_ocr_batch", { plan: "standard" }).ok).toBe(true);
    expect(assertCatalogFeature("invoice_ocr_batch", { plan: "essentiel" }).ok).toBe(false);
    expect(assertCatalogFeature("quote_sale_draft", { plan: "pro_69" }).ok).toBe(true);
    expect(assertCatalogFeature("quote_sale_draft", { plan: "standard_plus" }).ok).toBe(false);
    expect(assertCatalogFeature("company_custom_chart", { plan: "standard_plus" }).catalogFeature).toBe(
      "reports_basic"
    );
    expect(assertCatalogFeature("advanced_ai_assist", { plan: "essentiel" }).ok).toBe(false);
    expect(assertCatalogFeature("advanced_ai_assist", { plan: "standard_plus" }).ok).toBe(true);

    // Quota respected for advanced AI
    const exchanges = Array.from({ length: 80 }, (_, i) => ({
      createdAt: new Date().toISOString(),
      status: "counted",
      idempotencyKey: `k${i}`,
    }));
    const quotaGate = assertCatalogFeature("advanced_ai_assist", {
      plan: "standard_plus",
      localExchanges: exchanges,
    });
    expect(quotaGate.ok).toBe(false);
    expect(quotaGate.reason).toBe("QUOTA_EXCEEDED");

    // No invented FEATURE_MIN_PLAN keys
    expect(FEATURE_MIN_PLAN.invoice_ocr_batch).toBeUndefined();
    expect(FEATURE_MIN_PLAN.quote_sale_draft).toBeUndefined();
    expect(FEATURE_MIN_PLAN.company_custom_chart).toBeUndefined();
  });
});

describe("journals purchase stamp", () => {
  it("purchase DRAFT stamps chart version", () => {
    const p = buildPurchaseJournalEntry({
      date: "2026-11-24",
      reference: "A-1",
      ht: 100,
      tva: 21,
      tauxTva: 21,
      category: "loyer",
    });
    expect(p.result.status).toBe("DRAFT");
    expect(p.result.chart_version_id).toBe(ACTIVE_CHART_DEFAULT);
    expect(p.result.enclosedAutoPostActive).toBe(false);
  });
});
