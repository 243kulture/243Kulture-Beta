// @ts-check
/**
 * Parse Capacitor / email recovery URLs into a Supabase session.
 * Supports PKCE `code`, `token_hash`+`type`, and implicit hash tokens.
 *
 * @param {string | null | undefined} rawUrl
 * @param {import("@supabase/supabase-js").SupabaseClient} sb
 * @returns {Promise<{ handled: boolean, mode?: 'code' | 'token_hash' | 'implicit', error?: Error | null }>}
 */
export async function consumeAuthCallbackUrl(rawUrl, sb) {
  if (!rawUrl || typeof rawUrl !== "string" || !sb) {
    return { handled: false };
  }
  let u;
  try {
    const normalized = rawUrl.replace(/^jovatax:\/\//i, "https://jovatax.local/");
    u = new URL(normalized);
  } catch {
    return { handled: false };
  }

  const code = u.searchParams.get("code");
  if (code) {
    const { error } = await sb.auth.exchangeCodeForSession(code);
    return { handled: true, mode: "code", error: error || null };
  }

  const token_hash = u.searchParams.get("token_hash");
  const type = u.searchParams.get("type");
  if (token_hash && type) {
    // @ts-expect-error type is a string from the URL; GoTrue validates
    const { error } = await sb.auth.verifyOtp({ token_hash, type });
    return { handled: true, mode: "token_hash", error: error || null };
  }

  const hash = (u.hash || "").replace(/^#/, "");
  if (hash) {
    const hp = new URLSearchParams(hash);
    const access_token = hp.get("access_token");
    const refresh_token = hp.get("refresh_token");
    if (access_token && refresh_token) {
      const { error } = await sb.auth.setSession({ access_token, refresh_token });
      return { handled: true, mode: "implicit", error: error || null };
    }
  }

  return { handled: false };
}
