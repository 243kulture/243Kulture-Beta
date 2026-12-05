import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  REMEMBERED_EMAIL_KEY,
  REMEMBER_FLAG_KEY,
  loadRememberedLogin,
  saveRememberedLogin,
} from "./rememberedLogin.js";

function installMemoryLocalStorage() {
  /** @type {Map<string, string>} */
  const store = new Map();
  const localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(String(key), String(value));
    },
    removeItem: (key) => {
      store.delete(String(key));
    },
    clear: () => store.clear(),
  };
  vi.stubGlobal("localStorage", localStorage);
  return localStorage;
}

describe("rememberedLogin (email only)", () => {
  /** @type {ReturnType<typeof installMemoryLocalStorage>} */
  let ls;

  beforeEach(() => {
    ls = installMemoryLocalStorage();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("ne stocke que l’email quand remember=true", async () => {
    await saveRememberedLogin({ remember: true, email: "  beta@example.com " });
    expect(ls.getItem(REMEMBER_FLAG_KEY)).toBe("1");
    expect(ls.getItem(REMEMBERED_EMAIL_KEY)).toBe("beta@example.com");
    const loaded = await loadRememberedLogin();
    expect(loaded).toEqual({ remember: true, email: "beta@example.com" });
  });

  it("efface l’email quand remember=false", async () => {
    await saveRememberedLogin({ remember: true, email: "beta@example.com" });
    await saveRememberedLogin({ remember: false, email: "beta@example.com" });
    expect(ls.getItem(REMEMBER_FLAG_KEY)).toBeNull();
    expect(ls.getItem(REMEMBERED_EMAIL_KEY)).toBeNull();
    expect(await loadRememberedLogin()).toEqual({ remember: false, email: "" });
  });

  it("n’expose aucune API de stockage de mot de passe", () => {
    const src = readFileSync(fileURLToPath(new URL("./rememberedLogin.js", import.meta.url)), "utf8");
    expect(src).toMatch(/pas le mot de passe|Ne stocke jamais le mot de passe/i);
    expect(src).not.toMatch(/REMEMBERED_PASSWORD|savePassword|storePassword|encrypted_password/i);
    expect(src).toMatch(/REMEMBERED_EMAIL_KEY/);
  });
});
