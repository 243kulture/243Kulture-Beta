import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  APP_THEME_STORAGE_KEY,
  BRAND_SITE_PALETTE,
  DEFAULT_APP_THEME,
  THEME_PALETTES,
  applyDocumentTheme,
  normalizeAppThemeId,
  paletteFor,
  readAppThemeSync,
  saveAppTheme,
  themeLabel,
} from "./appTheme.js";

function stubDom() {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  const style = {
    _props: {},
    setProperty(k, v) {
      this._props[k] = v;
    },
    getPropertyValue(k) {
      return this._props[k] || "";
    },
  };
  const documentElement = {
    _attrs: {},
    style,
    setAttribute(k, v) {
      this._attrs[k] = v;
    },
    getAttribute(k) {
      return this._attrs[k] ?? null;
    },
    removeAttribute(k) {
      delete this._attrs[k];
    },
  };
  const document = {
    documentElement,
    querySelector: () => null,
  };
  vi.stubGlobal("localStorage", localStorage);
  vi.stubGlobal("document", document);
  return { localStorage, documentElement };
}

describe("appTheme", () => {
  beforeEach(() => {
    stubDom();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normalise green/white et synonymes FR", () => {
    expect(normalizeAppThemeId("green")).toBe("green");
    expect(normalizeAppThemeId("vert")).toBe("green");
    expect(normalizeAppThemeId("white")).toBe("white");
    expect(normalizeAppThemeId("blanc")).toBe("white");
    expect(normalizeAppThemeId("nope")).toBe(null);
  });

  it("défaut brand = green + palette site marque", () => {
    expect(DEFAULT_APP_THEME).toBe("green");
    expect(BRAND_SITE_PALETTE.brand).toBe("#123B32");
    expect(BRAND_SITE_PALETTE.gold).toBe("#F4B740");
    expect(BRAND_SITE_PALETTE.deep).toBe("#0a1f1a");
    expect(THEME_PALETTES.green.paper).toBe(BRAND_SITE_PALETTE.deep);
    expect(THEME_PALETTES.green.brand).toBe(BRAND_SITE_PALETTE.gold);
    expect(THEME_PALETTES.white.brand).toBe(BRAND_SITE_PALETTE.brand);
    expect(THEME_PALETTES.white.surface).toBe("#FFFFFF");
  });

  it("persiste et applique data-jt-theme", async () => {
    expect(readAppThemeSync()).toBe(null);
    await saveAppTheme("white");
    expect(localStorage.getItem(APP_THEME_STORAGE_KEY)).toBe("white");
    expect(readAppThemeSync()).toBe("white");
    expect(document.documentElement.getAttribute("data-jt-theme")).toBe("white");

    await saveAppTheme("green");
    expect(readAppThemeSync()).toBe("green");
    expect(document.documentElement.getAttribute("data-jt-theme")).toBe("green");
  });

  it("applyDocumentTheme pose les CSS vars brand", () => {
    applyDocumentTheme("green");
    expect(document.documentElement.style.getPropertyValue("--jt-accent")).toBe(BRAND_SITE_PALETTE.gold);
    expect(document.documentElement.style.getPropertyValue("--jt-paper")).toBe(BRAND_SITE_PALETTE.deep);
    applyDocumentTheme("white");
    expect(document.documentElement.style.getPropertyValue("--jt-brand")).toBe(BRAND_SITE_PALETTE.brand);
  });

  it("paletteFor + labels", () => {
    expect(paletteFor(null).theme).toBe("green");
    expect(themeLabel("green")).toMatch(/Vert/);
    expect(themeLabel("white")).toMatch(/Blanc/);
  });
});
