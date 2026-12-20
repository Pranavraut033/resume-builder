import { CloudIcon, OllamaIcon } from "@/components/icons";
import { ProviderMetadata, getAvailableProviders } from "@/lib/llm/providers";
import { ProviderType } from "@/types/llm";

export const PROVIDER_ICONS: Record<
  ProviderType,
  React.ComponentType<React.SVGProps<SVGSVGElement>>
> = {
  [ProviderType.OLLAMA]: OllamaIcon,
  [ProviderType.CUSTOM]: CloudIcon,
};

// Build provider info map
function buildProviderInfo(): Record<ProviderType, ProviderMetadata> {
  return getAvailableProviders().reduce(
    (acc, provider) => {
      // Only ollama + custom survive the host filter (see providers/index.ts),
      // so narrowing the package's open ProviderId back to our closed enum is
      // safe.
      acc[provider.type as ProviderType] = provider;
      return acc;
    },
    {} as Record<ProviderType, ProviderMetadata>
  );
}

export const PROVIDER_INFO = buildProviderInfo();
