/**
 * Profile photo upload to Storage bucket `avatars`.
 * Graceful if bucket/column missing — returns { ok:false, reason }.
 */

export function avatarObjectPath(userId, fileName = "avatar.jpg") {
  const safe = String(fileName || "avatar.jpg").replace(/[^\w.\-]+/g, "_").slice(0, 80);
  return `${userId}/${Date.now()}-${safe}`;
}

export async function uploadProfileAvatar({ supabase, userId, file }) {
  if (!supabase || !userId || !file) {
    return { ok: false, reason: "missing_args" };
  }
  if (String(userId).startsWith("demo-")) {
    return { ok: false, reason: "demo_user" };
  }

  const path = avatarObjectPath(userId, file.name || "avatar.jpg");
  try {
    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type || "image/jpeg" });
    if (uploadError) {
      return { ok: false, reason: uploadError.message || "upload_failed" };
    }
    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    const avatarUrl = pub?.publicUrl || null;
    if (!avatarUrl) return { ok: false, reason: "no_public_url" };

    const { error: updError } = await supabase
      .from("profiles")
      .update({ avatar_url: avatarUrl })
      .eq("id", userId);
    if (updError) {
      // File uploaded but column may be missing — still return URL for local UI
      return { ok: true, avatarUrl, persisted: false, reason: updError.message };
    }
    return { ok: true, avatarUrl, persisted: true };
  } catch (err) {
    return { ok: false, reason: err?.message || "exception" };
  }
}
