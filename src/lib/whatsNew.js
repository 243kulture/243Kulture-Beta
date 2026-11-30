/**
 * What's New catalog + pending entries for returning users.
 * Client catalog works without DB; server table is optional enrichment.
 */

export const WHATS_NEW_CATALOG_VERSION = "2026.11.30";

/** Built-in catalog shipped with the app (works before SQL GO). */
export const WHATS_NEW_CATALOG = [
  {
    id: "wn-2026-11-memory",
    version: WHATS_NEW_CATALOG_VERSION,
    platform: "all",
    audience: "all",
    title_fr: "Mémoire communautaire",
    body_fr: "Ton profil, tes publications, abonnements et messages restent sur les serveurs — change d'appareil sans tout perdre.",
    title_en: "Community memory",
    body_en: "Your profile, posts, follows and messages stay on the servers — switch devices without starting over.",
    sort_order: 10,
  },
  {
    id: "wn-2026-11-realtime",
    version: WHATS_NEW_CATALOG_VERSION,
    platform: "web",
    audience: "all",
    title_fr: "Fil en direct (web)",
    body_fr: "Publications, commentaires et réactions s'actualisent en temps réel quand tu es connecté.",
    title_en: "Live feed (web)",
    body_en: "Posts, comments and reactions refresh in realtime while you are online.",
    sort_order: 20,
  },
  {
    id: "wn-2026-11-prefs",
    version: WHATS_NEW_CATALOG_VERSION,
    platform: "all",
    audience: "all",
    title_fr: "Préférences multi-appareils",
    body_fr: "Thème et préférences communautaires suivent ton compte (dès que la migration serveur est active).",
    title_en: "Cross-device preferences",
    body_en: "Theme and community prefs follow your account (once the server migration is live).",
    sort_order: 25,
  },
  {
    id: "wn-2026-11-whatsnew",
    version: WHATS_NEW_CATALOG_VERSION,
    platform: "all",
    audience: "beta",
    title_fr: "Nouveautés Beta",
    body_fr: "Les comptes Beta gardent la même identité et le même historique vers la version publique.",
    title_en: "Beta What's New",
    body_en: "Beta accounts keep the same identity and history into the public release.",
    sort_order: 30,
  },
  {
    id: "wn-2026-11-native",
    version: WHATS_NEW_CATALOG_VERSION,
    platform: "android",
    audience: "all",
    title_fr: "Mises à jour Android",
    body_fr: "Sur Android, installe la dernière APK/Play pour les nouveautés natives — le web/PWA se met à jour tout seul.",
    title_en: "Android updates",
    body_en: "On Android, install the latest APK/Play build for native features — web/PWA updates automatically.",
    sort_order: 40,
  },
  {
    id: "wn-2026-11-ios",
    version: WHATS_NEW_CATALOG_VERSION,
    platform: "ios",
    audience: "all",
    title_fr: "Mises à jour iOS",
    body_fr: "Sur iOS, les nouveautés natives passent par TestFlight/App Store — distinct du web/PWA.",
    title_en: "iOS updates",
    body_en: "On iOS, native updates go through TestFlight/App Store — separate from web/PWA.",
    sort_order: 50,
  },
];

export function detectClientPlatform({ userAgent, capacitorPlatform } = {}) {
  if (capacitorPlatform === "android") return "android";
  if (capacitorPlatform === "ios") return "ios";
  const ua = String(userAgent || "");
  if (/android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  return "web";
}

export function compareVersions(a, b) {
  const pa = String(a || "").split(/[^\d]+/).filter(Boolean).map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "").split(/[^\d]+/).filter(Boolean).map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

export function filterPendingWhatsNew({
  catalog = WHATS_NEW_CATALOG,
  seenVersion = "",
  platform = "web",
  isBeta = true,
  isCreator = false,
  lang = "fr",
} = {}) {
  const list = Array.isArray(catalog) ? catalog : [];
  return list
    .filter((e) => {
      if (!e?.version) return false;
      if (seenVersion && compareVersions(e.version, seenVersion) <= 0) return false;
      if (e.platform !== "all" && e.platform !== platform) return false;
      if (e.audience === "creators" && !isCreator) return false;
      if (e.audience === "beta" && !isBeta) return false;
      return true;
    })
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
    .map((e) => ({
      id: e.id,
      version: e.version,
      platform: e.platform,
      title: lang === "en" ? (e.title_en || e.title_fr) : (e.title_fr || e.title_en),
      body: lang === "en" ? (e.body_en || e.body_fr) : (e.body_fr || e.body_en),
    }));
}

export function latestCatalogVersion(catalog = WHATS_NEW_CATALOG) {
  return (catalog || []).reduce((max, e) => {
    if (!e?.version) return max;
    return compareVersions(e.version, max) > 0 ? e.version : max;
  }, "");
}

export async function loadWhatsNewCatalog(supabase) {
  if (!supabase) return WHATS_NEW_CATALOG;
  try {
    const { data, error } = await supabase
      .from("whats_new_entries")
      .select("id, version, platform, title_fr, body_fr, title_en, body_en, audience, sort_order")
      .order("sort_order", { ascending: true });
    if (!error && Array.isArray(data) && data.length) return data;
  } catch {
    /* table missing */
  }
  return WHATS_NEW_CATALOG;
}
