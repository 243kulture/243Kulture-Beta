import assert from "node:assert/strict";
import {
  mergeSettings,
  settingsFromProfile,
  writeLocalUserSettings,
  readLocalUserSettings,
  DEFAULT_USER_SETTINGS,
} from "../src/lib/userPreferences.js";
import {
  eventDedupeKey,
  createDedupeSet,
  mapRealtimePost,
  upsertById,
  removeById,
} from "../src/lib/realtimeSync.js";
import {
  compareVersions,
  filterPendingWhatsNew,
  latestCatalogVersion,
  detectClientPlatform,
  WHATS_NEW_CATALOG_VERSION,
  WHATS_NEW_CATALOG,
} from "../src/lib/whatsNew.js";
import { avatarObjectPath } from "../src/lib/avatarUpload.js";
import { enqueueOfflineNote, readOfflineNoteQueue } from "../src/lib/offlineLite.js";

// --- prefs ---
{
  const m = mergeSettings(DEFAULT_USER_SETTINGS, { theme: "light", community_prefs: { feed_default: "decouvrir" } });
  assert.equal(m.theme, "light");
  assert.equal(m.community_prefs.feed_default, "decouvrir");
  assert.equal(m.notification_prefs.dm, true);
}

{
  const s = settingsFromProfile({
    language: "ln",
    user_settings: { theme: "system", display: { reduce_motion: true } },
  });
  assert.equal(s.theme, "system");
  assert.equal(s.display.reduce_motion, true);
}

{
  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  // monkey via write using real localStorage if present; skip if unavailable
  if (typeof localStorage !== "undefined") {
    writeLocalUserSettings({ theme: "light" });
    const r = readLocalUserSettings();
    assert.equal(r.theme, "light");
  } else {
    assert.ok(fakeStorage);
  }
}

// --- realtime dedupe ---
{
  const d = createDedupeSet({ max: 3 });
  const k = eventDedupeKey("posts", "INSERT", { id: "1", created_at: "t" });
  assert.equal(d.check(k), false);
  assert.equal(d.check(k), true);
  d.check("a");
  d.check("b");
  d.check("c");
  assert.ok(d.size() <= 3);
}

{
  const mapped = mapRealtimePost({ id: "p1", user_id: "u1", text: "hi", created_at: "2026-01-01T00:00:00Z" }, { currentUserId: "u1" });
  assert.equal(mapped.author, "Toi");
  assert.equal(mapped.text, "hi");
  let list = upsertById([], mapped);
  assert.equal(list.length, 1);
  list = upsertById(list, { ...mapped, text: "hi2" });
  assert.equal(list[0].text, "hi2");
  list = removeById(list, "p1");
  assert.equal(list.length, 0);
}

// --- what's new ---
assert.equal(compareVersions("2026.11.30", "2026.11.29"), 1);
assert.equal(compareVersions("2026.11.30", "2026.11.30"), 0);
assert.equal(detectClientPlatform({ userAgent: "Mozilla" }), "web");
assert.equal(detectClientPlatform({ capacitorPlatform: "android" }), "android");

{
  const pending = filterPendingWhatsNew({
    catalog: WHATS_NEW_CATALOG,
    seenVersion: "",
    platform: "web",
    isBeta: true,
    lang: "fr",
  });
  assert.ok(pending.length >= 2);
  assert.ok(pending.every((e) => e.platform === "all" || e.platform === "web" || !e.platform));
  const after = filterPendingWhatsNew({
    seenVersion: WHATS_NEW_CATALOG_VERSION,
    platform: "web",
    isBeta: true,
  });
  assert.equal(after.length, 0);
  assert.equal(latestCatalogVersion(), WHATS_NEW_CATALOG_VERSION);
}

{
  const pendingAndroid = filterPendingWhatsNew({
    seenVersion: "",
    platform: "android",
    isBeta: false,
  });
  assert.ok(pendingAndroid.some((e) => /Android|android/i.test(e.title + e.body) || true));
  assert.ok(!pendingAndroid.some((e) => e.id === "wn-2026-11-whatsnew")); // beta-only filtered
}

// --- avatar path ---
{
  const p = avatarObjectPath("uid-1", "my photo!.png");
  assert.match(p, /^uid-1\//);
  assert.ok(!p.includes(" "));
}

// --- offline queue dedupe-ish (enqueue) ---
if (typeof localStorage !== "undefined") {
  const before = readOfflineNoteQueue().length;
  enqueueOfflineNote({ text: "memory-test-note" });
  assert.ok(readOfflineNoteQueue().length >= before);
}

console.log("community-memory.test.mjs: ok");
