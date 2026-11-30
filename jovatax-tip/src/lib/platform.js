// @ts-check
/**
 * Détection runtime Web vs shell Capacitor.
 * Un seul backend Supabase Auth + données — pas de backend par plateforme.
 */

/**
 * @returns {boolean}
 */
export function isNativeShell() {
  try {
    // eslint-disable-next-line no-undef
    const cap = typeof window !== "undefined" ? window.Capacitor : undefined;
    if (cap && typeof cap.isNativePlatform === "function") {
      return cap.isNativePlatform() === true;
    }
  } catch {
    /* ignore */
  }
  return false;
}

/**
 * @returns {'web' | 'ios' | 'android' | 'unknown'}
 */
export function getRuntimePlatform() {
  if (!isNativeShell()) return "web";
  try {
    const cap = window.Capacitor;
    const p = typeof cap?.getPlatform === "function" ? cap.getPlatform() : "unknown";
    if (p === "ios" || p === "android") return p;
  } catch {
    /* ignore */
  }
  return "unknown";
}

/**
 * True si l’UI doit traiter safe-areas / clavier natif.
 * @returns {boolean}
 */
export function needsMobileChrome() {
  if (isNativeShell()) return true;
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
}

/**
 * Branche les deep links `jovatax://` (Auth recovery / PKCE).
 * @returns {Promise<void>}
 */
async function bindDeepLinks() {
  const { App } = await import("@capacitor/app");
  const handle = async (rawUrl) => {
    if (!rawUrl || typeof rawUrl !== "string") return;
    try {
      const { getSupabaseAsync } = await import("./supabase.js");
      const { consumeAuthCallbackUrl } = await import("./authDeepLink.js");
      const sb = await getSupabaseAsync();
      if (!sb) return;
      await consumeAuthCallbackUrl(rawUrl, sb);
    } catch {
      /* ignore URL malformée / session absente */
    }
  };
  const launch = await App.getLaunchUrl().catch(() => null);
  if (launch?.url) await handle(launch.url);
  App.addListener("appUrlOpen", (event) => {
    void handle(event?.url);
  });
}

/**
 * Initialise plugins Capacitor (no-op sur Web).
 * @returns {Promise<void>}
 */
export async function initNativeShell() {
  if (!isNativeShell()) return;
  try {
    const [{ StatusBar, Style }, { SplashScreen }, { Keyboard }] = await Promise.all([
      import("@capacitor/status-bar"),
      import("@capacitor/splash-screen"),
      import("@capacitor/keyboard"),
    ]);
    await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    await SplashScreen.hide().catch(() => {});
    Keyboard.addListener("keyboardWillShow", () => {
      document.documentElement.classList.add("nt-keyboard-open");
    });
    Keyboard.addListener("keyboardWillHide", () => {
      document.documentElement.classList.remove("nt-keyboard-open");
    });
    await bindDeepLinks().catch(() => {});
  } catch {
    /* plugins absents en preview web */
  }
}

/**
 * Enregistre le service worker PWA (Web/HTTPS uniquement — jamais dans Capacitor).
 * @returns {Promise<void>}
 */
export async function registerWebServiceWorker() {
  if (isNativeShell()) return;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const secure =
    location.protocol === "https:" ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1";
  if (!secure) return;
  try {
    await navigator.serviceWorker.register("./sw.js", { scope: "./" });
  } catch {
    /* hébergement sans SW — PWA installable peut rester partielle */
  }
}
