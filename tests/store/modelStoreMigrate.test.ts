import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/llm/clientLLM", () => ({
  EMPTY_MODELS_MAPS: {},
  fetchModels: vi.fn(),
}));

import { migrateModelStore } from "@/store/modelStore";

describe("migrateModelStore", () => {
  it("nulls an active pair whose provider was removed", () => {
    const out = migrateModelStore(
      { activeModelPair: ["gemini", "gemini-2.5-pro"] },
      0
    );
    expect(out?.activeModelPair).toBeNull();
  });

  it("keeps an ollama pair", () => {
    const out = migrateModelStore(
      { activeModelPair: ["ollama", "llama3:8b"] },
      0
    );
    expect(out?.activeModelPair).toEqual(["ollama", "llama3:8b"]);
  });

  it("drops hidden models and per-model entries of removed providers", () => {
    const out = migrateModelStore(
      {
        activeModelPair: null,
        hiddenModelsByProvider: { openai: ["gpt-4"], custom: ["m1"] },
        temperatureByModel: { "openai:gpt-4": 1, "ollama:llama3:8b": 0.2 },
      },
      0
    );
    expect(out?.hiddenModelsByProvider).toEqual({ custom: ["m1"] });
    expect(out?.temperatureByModel).toEqual({ "ollama:llama3:8b": 0.2 });
  });
});
