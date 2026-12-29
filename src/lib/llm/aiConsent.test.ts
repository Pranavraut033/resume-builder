import { beforeEach, describe, expect, it, vi } from "vitest";

import { ensureAiConsent, setAiConsentHandler } from "./aiConsent";

describe("ensureAiConsent", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    });
    setAiConsentHandler(null);
  });

  it("blocks without a yes, and asks once after one", async () => {
    await expect(ensureAiConsent("openai", true)).rejects.toThrow();
    const ask = vi.fn().mockResolvedValue(true);
    setAiConsentHandler(ask);
    await ensureAiConsent("openai", true);
    await ensureAiConsent("openai", true);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("never asks for Ollama or in the direct build", async () => {
    await ensureAiConsent("ollama", true);
    await ensureAiConsent("openai", false);
  });
});
