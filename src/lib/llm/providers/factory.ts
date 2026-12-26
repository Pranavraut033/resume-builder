/**
 * Host shim around @pranavraut033/llm-core's provider factory.
 *
 * Registers the built-in providers plus `custom`, injects API-key retrieval from
 * `keyStorage` as the package's `keyResolver`, and keeps the legacy
 * `ProviderFactory.getInstance` caching API so existing call sites
 * (clientLLM, llmService, atsLLMClient) don't need to change.
 */

import {
  getProviderInstance as coreGetProviderInstance,
  LLMProvider,
} from "@pranavraut033/llm-core";

import { getApiKey } from "@/lib/keyStorage";
import { getOllamaHost } from "@/lib/llm/customEndpoint";
import { ProviderType } from "@/types/llm";

// Side-effect import: registers llm-core's built-in providers with the shared
// registry (the host only exposes ollama, see ./index). MUST happen before any
// getInstance calls.
import "@pranavraut033/llm-core/providers/register-builtins";
// Side-effect import: registers the user-configurable OpenAI-compatible slot.
import "./customProvider";

/**
 * Get a provider instance by type.
 * Handles API key retrieval for cloud providers via keyStorage.
 */
export async function getProviderInstance(
  type: ProviderType
): Promise<LLMProvider> {
  return coreGetProviderInstance(type, {
    // Ollama's "key" is its host URL, kept in localStorage (no keychain).
    keyResolver: async (provider) =>
      provider === ProviderType.OLLAMA
        ? getOllamaHost() || null
        : getApiKey(provider),
  });
}

/**
 * Legacy factory for backwards compatibility during migration.
 * Prefer getProviderInstance() for new code.
 */
export class ProviderFactory {
  private static instances: Map<string, LLMProvider> = new Map();

  static async getInstance(providerName: string): Promise<LLMProvider | null> {
    try {
      const type = providerName as ProviderType;

      const cacheKey = type;
      if (this.instances.has(cacheKey)) {
        return this.instances.get(cacheKey)!;
      }

      const instance = await getProviderInstance(type);
      this.instances.set(cacheKey, instance);
      return instance;
    } catch (error) {
      // Missing API key is an expected state for an unconfigured provider,
      // not a failure — callers (e.g. fetchModels) already treat a null
      // return as "not available" and log accordingly.
      const isMissingKey =
        error instanceof Error &&
        error.message.includes("No API key configured");
      if (!isMissingKey) {
        console.error(
          `Failed to get provider instance for ${providerName}:`,
          error
        );
      }
      return null;
    }
  }

  static clearCache(): void {
    this.instances.clear();
  }
}
