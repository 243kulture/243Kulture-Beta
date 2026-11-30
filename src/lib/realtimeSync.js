/**
 * Supabase Realtime helpers for community tables.
 * Dedupes events by table+id+event; reconnects via channel status callbacks.
 */

export const REALTIME_TABLES = [
  "posts",
  "post_comments",
  "post_reactions",
  "post_reposts",
  "user_follows",
  "messages",
  "notifications",
  "profiles",
];

export function eventDedupeKey(table, eventType, row) {
  const id = row?.id ?? `${row?.follower_id || ""}:${row?.followed_id || ""}:${row?.post_id || ""}:${row?.user_id || ""}`;
  const updated = row?.updated_at || row?.created_at || row?.read_at || "";
  return `${table}:${eventType}:${id}:${updated}`;
}

export function createDedupeSet({ max = 400 } = {}) {
  const seen = new Set();
  const order = [];
  return {
    check(key) {
      if (!key) return false;
      if (seen.has(key)) return true;
      seen.add(key);
      order.push(key);
      while (order.length > max) {
        const old = order.shift();
        seen.delete(old);
      }
      return false;
    },
    size() {
      return seen.size;
    },
  };
}

/**
 * Subscribe to postgres_changes on community tables.
 * handlers: { onPosts, onComments, onReactions, onReposts, onFollows, onMessages, onNotifications, onProfiles, onStatus }
 * Returns unsubscribe function.
 */
export function subscribeCommunityRealtime(supabase, { userId, handlers = {}, channelName } = {}) {
  if (!supabase || !userId) {
    return () => {};
  }

  const dedupe = createDedupeSet();
  const name = channelName || `kulture-community:${userId}`;
  const channel = supabase.channel(name);

  const wrap = (table, handler) => (payload) => {
    if (typeof handler !== "function") return;
    const row = payload?.new || payload?.old || {};
    const key = eventDedupeKey(table, payload?.eventType || "X", row);
    if (dedupe.check(key)) return;
    handler(payload);
  };

  channel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "posts" },
    wrap("posts", handlers.onPosts),
  );
  channel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "post_comments" },
    wrap("post_comments", handlers.onComments),
  );
  channel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "post_reactions" },
    wrap("post_reactions", handlers.onReactions),
  );
  channel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "post_reposts" },
    wrap("post_reposts", handlers.onReposts),
  );
  channel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "user_follows" },
    wrap("user_follows", handlers.onFollows),
  );
  channel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "messages", filter: `recipient_id=eq.${userId}` },
    wrap("messages", handlers.onMessages),
  );
  channel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "messages", filter: `sender_id=eq.${userId}` },
    wrap("messages", handlers.onMessages),
  );
  channel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
    wrap("notifications", handlers.onNotifications),
  );
  channel.on(
    "postgres_changes",
    { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${userId}` },
    wrap("profiles", handlers.onProfiles),
  );

  channel.subscribe((status) => {
    handlers.onStatus?.(status);
  });

  return () => {
    try {
      supabase.removeChannel(channel);
    } catch {
      /* ignore */
    }
  };
}

/** Map a posts INSERT/UPDATE payload into the App feed shape (partial). */
export function mapRealtimePost(row, { currentUserId } = {}) {
  if (!row || !row.id) return null;
  return {
    id: row.id,
    authorId: row.user_id,
    author: row.user_id === currentUserId ? "Toi" : "Membre",
    icon: "🎶",
    time: row.created_at
      ? new Date(row.created_at).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" })
      : "",
    text: row.text || "",
    media_url: row.media_url || null,
    media_type: row.media_type || null,
  };
}

export function upsertById(list, item) {
  const arr = Array.isArray(list) ? [...list] : [];
  if (!item?.id) return arr;
  const idx = arr.findIndex((x) => x.id === item.id);
  if (idx >= 0) arr[idx] = { ...arr[idx], ...item };
  else arr.unshift(item);
  return arr;
}

export function removeById(list, id) {
  return (Array.isArray(list) ? list : []).filter((x) => x.id !== id);
}
