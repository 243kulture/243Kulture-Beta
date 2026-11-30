// @ts-check
import { describe, expect, it, vi } from "vitest";
import { consumeAuthCallbackUrl } from "./authDeepLink.js";

describe("consumeAuthCallbackUrl", () => {
  it("ignore URL absente", async () => {
    expect(await consumeAuthCallbackUrl(null, {})).toEqual({ handled: false });
  });

  it("échange un code PKCE", async () => {
    const exchangeCodeForSession = vi.fn(async () => ({ error: null }));
    const sb = { auth: { exchangeCodeForSession } };
    const res = await consumeAuthCallbackUrl("jovatax://auth/callback?code=abc", sb);
    expect(res).toEqual({ handled: true, mode: "code", error: null });
    expect(exchangeCodeForSession).toHaveBeenCalledWith("abc");
  });

  it("vérifie token_hash recovery", async () => {
    const verifyOtp = vi.fn(async () => ({ error: null }));
    const sb = { auth: { verifyOtp } };
    const res = await consumeAuthCallbackUrl(
      "jovatax://auth/callback?token_hash=th&type=recovery",
      sb
    );
    expect(res.handled).toBe(true);
    expect(res.mode).toBe("token_hash");
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: "th", type: "recovery" });
  });

  it("applique tokens implicites depuis le hash", async () => {
    const setSession = vi.fn(async () => ({ error: null }));
    const sb = { auth: { setSession } };
    const res = await consumeAuthCallbackUrl(
      "jovatax://auth/callback#access_token=at&refresh_token=rt&type=recovery",
      sb
    );
    expect(res).toEqual({ handled: true, mode: "implicit", error: null });
    expect(setSession).toHaveBeenCalledWith({ access_token: "at", refresh_token: "rt" });
  });
});
