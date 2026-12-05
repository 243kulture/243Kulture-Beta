// @ts-check
/**
 * Thème app Jovatax — tip-only.
 * - green (défaut brand) : deep green #0a1f1a / #123B32 + or #F4B740 (aligné site marque)
 * - white : look actuel paper/blanc + accents brand
 * Persistance locale (localStorage / Capacitor Preferences). Changeable dans Paramètres.
 */
import { isNativeShell } from "../lib/platform.js";

/** @typedef {"green" | "white"} AppThemeId */

export const APP_THEME_STORAGE_KEY = "jovatax.app_theme";
export const APP_THEME_IDS = /** @type {const} */ (["green", "white"]);
/** Défaut brand — site marque / app immersive. */
export const DEFAULT_APP_THEME = /** @type {AppThemeId} */ ("green");

/** Tokens partagés site marque ↔ app (cohérence palette). */
export const BRAND_SITE_PALETTE = {
  deep: "#0a1f1a",
  brand: "#123B32",
  gold: "#F4B740",
  inkLight: "#E8F2EE",
  muted: "#A8C0B6",
  mutedDeep: "#7F9B90",
  link: "#2F6A87",
};

/**
 * Palette JS inline (`C` dans jovatax-app) — white = look actuel.
 * @type {Record<AppThemeId, Record<string, string>>}
 */
export const THEME_PALETTES = {
  white: {
    brand: BRAND_SITE_PALETTE.brand,
    brandSoft: "#E6EFEC",
    paper: "#F8FAFC",
    surface: "#FFFFFF",
    ink: "#1F2937",
    line: "#E2E8F0",
    muted: "#64748B",
    marker: BRAND_SITE_PALETTE.gold,
    mine: "#16A34A",
    mineSoft: "#E8F8EE",
    link: BRAND_SITE_PALETTE.link,
    linkSoft: "#E8F1F5",
    l1: "#334155",
    l2: "#475569",
    l3: "#64748B",
    alert: "#B42318",
    alertSoft: "#FEF3F2",
    estimateSoft: "#EEF2F6",
    missingSoft: "#FFF7E6",
    missingFg: "#92610A",
    warnSoft: "#FFF4D6",
    warnFg: "#92610A",
    onBrand: "#FFFFFF",
  },
  green: {
    brand: BRAND_SITE_PALETTE.gold,
    brandSoft: "rgba(244, 183, 64, 0.16)",
    paper: BRAND_SITE_PALETTE.deep,
    surface: BRAND_SITE_PALETTE.brand,
    ink: BRAND_SITE_PALETTE.inkLight,
    line: "rgba(244, 183, 64, 0.22)",
    muted: BRAND_SITE_PALETTE.muted,
    marker: BRAND_SITE_PALETTE.gold,
    mine: "#3DDC97",
    mineSoft: "rgba(61, 220, 151, 0.14)",
    link: "#7EB8D4",
    linkSoft: "rgba(47, 106, 135, 0.28)",
    l1: "#D5E4DE",
    l2: BRAND_SITE_PALETTE.muted,
    l3: BRAND_SITE_PALETTE.mutedDeep,
    alert: "#F97066",
    alertSoft: "rgba(180, 35, 24, 0.22)",
    estimateSoft: "rgba(232, 242, 238, 0.08)",
    missingSoft: "rgba(244, 183, 64, 0.14)",
    missingFg: "#F4B740",
    warnSoft: "rgba(244, 183, 64, 0.18)",
    warnFg: "#F4B740",
    onBrand: BRAND_SITE_PALETTE.deep,
  },
};

/**
 * @param {unknown} raw
 * @returns {AppThemeId | null}
 */
export function normalizeAppThemeId(raw) {
  const v = String(raw || "")
    .trim()
    .toLowerCase();
  if (v === "green" || v === "vert") return "green";
  if (v === "white" || v === "blanc" || v === "light") return "white";
  return null;
}

/**
 * @param {string} key
 * @returns {Promise<string | null>}
 */
async function storageGet(key) {
  if (isNativeShell()) {
    const { Preferences } = await import("@capacitor/preferences");
    const { value } = await Preferences.get({ key });
    return value ?? null;
  }
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(key);
}

/**
 * @param {string} key
 * @param {string} value
 * @returns {Promise<void>}
 */
async function storageSet(key, value) {
  if (isNativeShell()) {
    const { Preferences } = await import("@capacitor/preferences");
    await Preferences.set({ key, value });
    return;
  }
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(key, value);
}

/**
 * Lecture sync web (évite FOUC). Native → null jusqu’à load async.
 * @returns {AppThemeId | null}
 */
export function readAppThemeSync() {
  if (typeof localStorage === "undefined") return null;
  try {
    return normalizeAppThemeId(localStorage.getItem(APP_THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * @returns {Promise<AppThemeId | null>} null = jamais choisi
 */
export async function loadAppTheme() {
  try {
    return normalizeAppThemeId(await storageGet(APP_THEME_STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * @param {AppThemeId} id
 * @returns {Promise<AppThemeId>}
 */
export async function saveAppTheme(id) {
  const theme = normalizeAppThemeId(id) || DEFAULT_APP_THEME;
  await storageSet(APP_THEME_STORAGE_KEY, theme);
  applyDocumentTheme(theme);
  return theme;
}

/**
 * Applique data-jt-theme + meta theme-color + StatusBar native.
 * @param {AppThemeId} id
 */
export function applyDocumentTheme(id) {
  const theme = normalizeAppThemeId(id) || DEFAULT_APP_THEME;
  const palette = THEME_PALETTES[theme];
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.setAttribute("data-jt-theme", theme);
    root.style.colorScheme = theme === "green" ? "dark" : "light";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "green" ? BRAND_SITE_PALETTE.deep : BRAND_SITE_PALETTE.brand);
    }
    const scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) {
      scheme.setAttribute("content", theme === "green" ? "dark" : "light");
    }
    // CSS custom properties (shell / FAB / body)
    root.style.setProperty("--jt-brand", theme === "green" ? BRAND_SITE_PALETTE.brand : palette.brand);
    root.style.setProperty("--jt-brand-action", palette.brand);
    root.style.setProperty("--jt-brand-soft", palette.brandSoft);
    root.style.setProperty("--jt-success", palette.mine);
    root.style.setProperty("--jt-success-soft", palette.mineSoft);
    root.style.setProperty("--jt-accent", palette.marker);
    root.style.setProperty("--jt-paper", palette.paper);
    root.style.setProperty("--jt-paper-deep", theme === "green" ? BRAND_SITE_PALETTE.deep : "#eef2f6");
    root.style.setProperty("--jt-surface", palette.surface);
    root.style.setProperty("--jt-ink", palette.ink);
    root.style.setProperty("--jt-line", palette.line);
    root.style.setProperty("--jt-muted", palette.muted);
    root.style.setProperty("--jt-link", palette.link);
    root.style.setProperty("--jt-link-soft", palette.linkSoft);
    root.style.setProperty("--jt-l1", palette.l1);
    root.style.setProperty("--jt-l2", palette.l2);
    root.style.setProperty("--jt-l3", palette.l3);
    root.style.setProperty("--jt-alert", palette.alert);
    root.style.setProperty("--jt-alert-soft", palette.alertSoft);
    root.style.setProperty("--jt-estimate-soft", palette.estimateSoft);
    root.style.setProperty("--jt-missing-soft", palette.missingSoft);
    root.style.setProperty("--jt-missing-fg", palette.missingFg);
    root.style.setProperty("--jt-warn-fg", palette.warnFg);
    root.style.setProperty("--jt-warn-soft", palette.warnSoft);
    root.style.setProperty("--jt-on-brand", palette.onBrand);
    if (theme === "green") {
      root.style.setProperty(
        "--jt-atmosphere",
        `radial-gradient(120% 80% at 8% -8%, rgba(244, 183, 64, 0.14), transparent 55%),
         radial-gradient(90% 60% at 100% 0%, rgba(18, 59, 50, 0.55), transparent 48%),
         linear-gradient(180deg, ${BRAND_SITE_PALETTE.deep} 0%, #0d2822 45%, ${BRAND_SITE_PALETTE.brand} 100%)`
      );
    } else {
      root.style.setProperty(
        "--jt-atmosphere",
        `radial-gradient(120% 80% at 8% -8%, rgba(18, 59, 50, 0.1), transparent 55%),
         radial-gradient(90% 60% at 100% 0%, rgba(244, 183, 64, 0.16), transparent 48%),
         linear-gradient(180deg, #f8fafc 0%, #f3f6f4 45%, #eef2f0 100%)`
      );
    }
  }
  void syncNativeChrome(theme);
  return theme;
}

/**
 * @param {AppThemeId} theme
 */
async function syncNativeChrome(theme) {
  if (!isNativeShell()) return;
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    // Style.Light = icônes claires (fond sombre) ; Style.Dark = icônes sombres (fond clair)
    await StatusBar.setStyle({ style: theme === "green" ? Style.Light : Style.Dark }).catch(() => {});
    if (typeof StatusBar.setBackgroundColor === "function") {
      await StatusBar.setBackgroundColor({
        color: theme === "green" ? BRAND_SITE_PALETTE.deep : "#F8FAFC",
      }).catch(() => {});
    }
  } catch {
    /* preview web */
  }
}

/**
 * Palette JS pour un id (fallback défaut brand).
 * @param {AppThemeId | null | undefined} id
 */
export function paletteFor(id) {
  const theme = normalizeAppThemeId(id) || DEFAULT_APP_THEME;
  return { theme, colors: { ...THEME_PALETTES[theme] } };
}

/**
 * Libellés UI FR.
 * @param {AppThemeId} id
 */
export function themeLabel(id) {
  return id === "white" ? "Blanc" : "Vert Jovatax";
}

/**
 * @param {AppThemeId} id
 */
export function themeBlurb(id) {
  return id === "white"
    ? "Fond clair actuel, accents vert et or."
    : "Vert profond et or — comme le site marque.";
}
