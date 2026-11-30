// @ts-check
import { describe, expect, it } from "vitest";
import { getRuntimePlatform, isNativeShell, needsMobileChrome } from "./platform.js";

describe("platform helpers", () => {
  it("signale web hors Capacitor", () => {
    expect(isNativeShell()).toBe(false);
    expect(getRuntimePlatform()).toBe("web");
  });

  it("needsMobileChrome est booléen", () => {
    expect(typeof needsMobileChrome()).toBe("boolean");
  });

  it("expose registerWebServiceWorker (no-op hors SW/HTTPS)", async () => {
    const { registerWebServiceWorker } = await import("./platform.js");
    await expect(registerWebServiceWorker()).resolves.toBeUndefined();
  });
});
