/**
 * Provider barrel.
 *
 * Re-exports the registry/factory primitives from `@pranavraut033/llm-core`,
 * plus the host's `ProviderFactory` shim. The host only exposes `ollama` and
 * `custom`, so `getAvailableProviders`/`getAvailableProviderTypes` filter
 * llm-core's registry down to those two.
 */

import {
  getAvailableProviders as coreGetAvailableProviders,
  getAvailableProviderTypes as coreGetAvailableProviderTypes,
} from "@pranavraut033/llm-core";

import { ProviderType } from "@/types/llm";

export {
  ProviderRegistry,
  getRegistry,
  LLMProvider,
} from "@pranavraut033/llm-core";
export type {
  ProviderMetadata,
  StructureResult,
} from "@pranavraut033/llm-core";

export { ProviderFactory, getProviderInstance } from "./factory";

// ponytail: llm-core registers all 10 builtins; host filters. Register ollama alone if llm-core ever exports it.
const KEPT_PROVIDERS: string[] = [ProviderType.OLLAMA, ProviderType.CUSTOM];

export const getAvailableProviders = () =>
  coreGetAvailableProviders().filter((p) => KEPT_PROVIDERS.includes(p.type));

export const getAvailableProviderTypes = () =>
  coreGetAvailableProviderTypes().filter((t) => KEPT_PROVIDERS.includes(t));
