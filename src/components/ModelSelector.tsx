/**
 * Model Selector Component (Presenter)
 *
 * Lists every fetched model (minus ones hidden in Settings) in a modal.
 * This is a pure presenter component that:
 * - Reads visible models and last used model from store (read-only)
 * - Does NOT update any store state
 * - Emits selected model via callback: {model, provider}
 * - Defaults to last used model from store
 */

"use client";

import { Combobox } from "@headlessui/react";
import {
  supportsReasoning,
  supportsTemperature,
} from "@pranavraut033/llm-core";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Icon } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { PROVIDER_INFO, PROVIDER_ICONS } from "@/lib/llm/providerMetaInfo";
import {
  getVisibleModels,
  type ModelProviderPair,
  useModelStore,
} from "@/store/modelStore";
import { ProviderType } from "@/types/llm";

import type { ReasoningEffort } from "@pranavraut033/llm-core";

const REASONING_EFFORTS: ReasoningEffort[] = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

interface ModelSelectorProps {
  /** Callback when user selects a model. Emits {model, provider} */
  onModelSelected?: (model: string, provider: ProviderType) => void;
  label?: string;
  className?: string;
  /** "compact" = the one header button; "note" = one-line "Using X · Change". */
  variant?: "note" | "compact";
  /**
   * Which model this picks. "primary" (default) is the app-wide model.
   * "email" is the dedicated Email AI Model (`emailModelPair`): it falls back
   * to the primary model when unset, and picking one never touches the primary.
   */
  scope?: "primary" | "email";
}

export function ModelSelector({
  onModelSelected,
  label = "Select Model",
  className = "",
  variant = "note",
  scope = "primary",
}: ModelSelectorProps) {
  const {
    modelsByProvider,
    hiddenModelsByProvider,
    activeModelPair,
    emailModelPair,
    setSelectedModel,
    setEmailModel,
    getReasoningEffort,
    setReasoningEffort,
    getTemperature,
    setTemperature,
    getTopP,
    setTopP,
  } = useModelStore();

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  const openPicker = () => {
    setQuery("");
    setIsOpen(true);
  };

  const isEmail = scope === "email";
  // Email scope shows the inherited primary model until one is chosen.
  const chosenPair = isEmail ? emailModelPair : activeModelPair;
  const shownPair = isEmail
    ? (emailModelPair ?? activeModelPair)
    : activeModelPair;
  const isInherited = isEmail && !emailModelPair;

  const activeReasoningEffort = activeModelPair
    ? getReasoningEffort(activeModelPair[0], activeModelPair[1])
    : null;
  const activeModelSupportsReasoning = activeModelPair
    ? supportsReasoning(activeModelPair[1])
    : false;

  const activeTemperature = activeModelPair
    ? getTemperature(activeModelPair[0], activeModelPair[1])
    : null;
  // Top P is part of the same OpenAI sampling-param family as temperature —
  // reasoning models reject both, so they share one capability check.
  const activeModelSupportsTemperature = activeModelPair
    ? supportsTemperature(activeModelPair[1])
    : false;
  const activeTopP = activeModelPair
    ? getTopP(activeModelPair[0], activeModelPair[1])
    : null;
  const hasAdvancedOptions =
    activeModelSupportsReasoning || activeModelSupportsTemperature;

  // All fetched models minus the ones hidden in Settings.
  const visibleByProvider = useMemo(
    () =>
      getVisibleModels({
        modelsByProvider,
        hiddenModelsByProvider,
        activeModelPair,
      }),
    [modelsByProvider, hiddenModelsByProvider, activeModelPair]
  );
  const modelCount = visibleByProvider.reduce((n, g) => n + g.models.length, 0);
  // Every word must match, in any order, so "claude free" or "openrouter qwen"
  // narrows a long list without knowing the exact model id.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shownGroups = visibleByProvider
    .map(({ provider, models }) => ({
      provider,
      models: models.filter((model) => {
        const text =
          `${PROVIDER_INFO[provider].name} ${provider} ${model}`.toLowerCase();
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((g) => g.models.length > 0);

  const handleModelClick = (model: string, provider: ProviderType) => {
    if (isEmail) setEmailModel(provider, model);
    else setSelectedModel(provider, model);
    onModelSelected?.(model, provider);
    // Keep the modal open — advanced options (reasoning effort, temperature)
    // for the newly-picked model render right below, and closing here would
    // hide them before the user can see or adjust them.
  };

  // No AI set up yet is a normal first-run state, not an error: stay quiet.
  if (visibleByProvider.length === 0) {
    return variant === "compact" ? (
      <Link
        href="/settings/mcp"
        title="Use your ChatGPT, Claude or Gemini subscription. No API key needed."
        className={`border-agent-outline-variant bg-agent-surface-container text-agent-on-surface inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-all hover:shadow-md active:scale-95 ${className}`}
      >
        <Icon name="slidersHorizontal" className="h-4 w-4" />
        Connect your AI
      </Link>
    ) : (
      <p className={`text-agent-on-surface-variant text-xs ${className}`}>
        No AI set up yet ·{" "}
        <Link
          href="/settings/mcp"
          className="text-agent-primary font-semibold hover:underline"
        >
          Connect your AI
        </Link>
      </p>
    );
  }

  const ActiveIcon = shownPair ? PROVIDER_ICONS[shownPair[0]] : undefined;

  const getProviderIcon = (provider: ProviderType) => {
    const IconComponent = PROVIDER_ICONS[provider];
    return <IconComponent className="h-4 w-4" />;
  };
  return (
    <>
      {variant === "compact" ? (
        <button
          type="button"
          onClick={openPicker}
          className={`flex items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-sm font-medium transition-all hover:shadow-md active:scale-95 ${className}`}
          style={{
            background: "var(--color-agent-primary-container)",
            color: "var(--color-agent-on-primary-container)",
            border: "1px solid var(--color-agent-outline-variant)",
          }}
        >
          <div className="flex items-center gap-2">
            <Icon name="slidersHorizontal" className="h-4 w-4" />
            <span
              className="max-w-64 truncate"
              title={shownPair ? shownPair[1] : undefined}
            >
              {isEmail && "Email AI: "}
              {shownPair ? `${shownPair[0]} - ${shownPair[1]}` : label}
              {isInherited && " (primary)"}
            </span>
          </div>
          <Icon name="chevronDown" className="h-4 w-4 opacity-60" />
        </button>
      ) : (
        <p
          className={`text-agent-on-surface-variant flex flex-wrap items-center gap-1 text-xs ${className}`}
        >
          {ActiveIcon && <ActiveIcon className="size-3.5" />}
          <span>
            {isEmail ? "Email AI uses " : "Using "}
            <span className="text-agent-on-surface font-medium">
              {shownPair ? shownPair[1] : "no model"}
            </span>
            {isInherited && " (primary)"}
            {" · "}
          </span>
          <button
            type="button"
            onClick={openPicker}
            className="text-agent-primary font-semibold hover:underline"
          >
            Change
          </button>
        </p>
      )}

      {/* Modal Window */}
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={isEmail ? "Select Email AI Model" : "Select Model"}
        size="md"
      >
        <div className="space-y-5">
          <p
            className="-mt-1 text-xs"
            style={{ color: "var(--color-agent-on-surface-variant)" }}
          >
            Need a different model or provider?{" "}
            <Link
              href="/settings"
              className="font-semibold underline"
              style={{ color: "var(--color-agent-primary)" }}
              onClick={() => setIsOpen(false)}
            >
              Hide models in Settings
            </Link>
          </p>

          {isEmail && (
            <div>
              <p className="text-agent-on-surface-variant mb-2 text-xs">
                Used to classify emails and read job alerts. Leave on the
                primary model unless you want a cheaper one for this.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEmailModel(null, null);
                }}
                aria-pressed={isInherited}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition-all hover:shadow-sm active:scale-95 ${
                  isInherited
                    ? "border-agent-primary bg-agent-primary text-agent-on-primary"
                    : "border-agent-outline-variant bg-agent-surface-container text-agent-on-surface"
                }`}
              >
                Use primary model
              </button>
            </div>
          )}

          {/* Always-open list: scrolls inside its own box so the advanced
              options stay reachable with OpenRouter's hundreds of models. */}
          <Combobox<ModelProviderPair | null>
            value={chosenPair}
            by={(a, b) => a?.[0] === b?.[0] && a?.[1] === b?.[1]}
            onChange={(pair) => pair && handleModelClick(pair[1], pair[0])}
          >
            <div className="border-agent-outline-variant overflow-hidden rounded-lg border">
              <Combobox.Input
                autoFocus
                // Headless rewrites the input from displayValue after a pick;
                // returning the query keeps the box and the filter in sync.
                displayValue={() => query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setQuery("");
                }}
                placeholder={`Search ${modelCount} models…`}
                aria-label="Search models"
                autoComplete="off"
                className="border-agent-outline-variant bg-agent-surface-container text-agent-on-surface focus-visible:ring-agent-primary w-full border-b px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset"
              />
              <Combobox.Options
                static
                className="max-h-72 overflow-y-auto pb-1 outline-none"
              >
                {shownGroups.length === 0 && (
                  <p className="text-agent-on-surface-variant px-3 py-6 text-center text-sm">
                    No models match &ldquo;{query.trim()}&rdquo;.
                  </p>
                )}
                {shownGroups.map(({ provider, models }) => (
                  <div
                    key={provider}
                    role="group"
                    aria-label={PROVIDER_INFO[provider].name}
                  >
                    <div className="bg-agent-surface text-agent-on-surface-variant sticky top-0 z-10 flex items-center gap-2 px-3 py-2 text-xs font-semibold">
                      {getProviderIcon(provider)}
                      {PROVIDER_INFO[provider].name}
                      <span className="ml-auto font-normal tabular-nums">
                        {models.length}
                      </span>
                    </div>
                    {models.map((model) => (
                      <Combobox.Option
                        key={model}
                        value={[provider, model] as ModelProviderPair}
                        className="text-agent-on-surface hover:bg-agent-surface-container data-focus:bg-agent-surface-container data-selected:text-agent-primary flex cursor-pointer scroll-mt-8 items-center justify-between gap-3 px-3 py-2 text-sm data-selected:font-semibold"
                      >
                        {({ selected }) => (
                          <>
                            <span className="min-w-0 break-all">{model}</span>
                            {selected && (
                              <Icon name="check" className="h-4 w-4 shrink-0" />
                            )}
                          </>
                        )}
                      </Combobox.Option>
                    ))}
                  </div>
                ))}
              </Combobox.Options>
            </div>
          </Combobox>

          {/* Advanced options — only for the active model, and only the
              controls that model actually supports (e.g. reasoning models
              reject `temperature` outright, so it's hidden rather than sent
              and rejected by the API). */}
          {!isEmail && activeModelPair && hasAdvancedOptions && (
            <div
              className="border-t pt-4"
              style={{ borderColor: "var(--color-agent-outline-variant)" }}
            >
              <p
                className="mb-3 text-sm font-semibold"
                style={{ color: "var(--color-agent-on-surface)" }}
              >
                Advanced options for {activeModelPair[1]}
              </p>

              {activeModelSupportsReasoning && (
                <div className="mb-4">
                  <p
                    className="mb-2 flex items-center gap-1.5 text-xs font-medium"
                    style={{ color: "var(--color-agent-on-surface)" }}
                  >
                    Reasoning effort
                    <span
                      title="How much the model 'thinks' before answering. Higher effort can improve quality on hard tasks but is slower and costs more tokens. Provider default is used unless you pick one."
                      className="inline-flex cursor-help"
                    >
                      <Icon
                        name="info"
                        className="text-agent-on-surface-variant h-3.5 w-3.5"
                      />
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {REASONING_EFFORTS.map((effort) => {
                      const isSelected = activeReasoningEffort === effort;
                      return (
                        <button
                          key={effort}
                          onClick={() =>
                            setReasoningEffort(
                              activeModelPair[0],
                              activeModelPair[1],
                              isSelected ? null : effort
                            )
                          }
                          className="rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-all hover:shadow-sm active:scale-95"
                          style={{
                            background: isSelected
                              ? "var(--color-agent-primary)"
                              : "var(--color-agent-surface-container)",
                            color: isSelected
                              ? "var(--color-agent-on-primary)"
                              : "var(--color-agent-on-surface)",
                            border: isSelected
                              ? "2px solid var(--color-agent-primary)"
                              : "1px solid var(--color-agent-outline-variant)",
                          }}
                        >
                          {effort}
                        </button>
                      );
                    })}
                  </div>
                  <p
                    className="mt-2 text-xs"
                    style={{ color: "var(--color-agent-on-surface-variant)" }}
                  >
                    Click a selected value again to clear it.
                  </p>
                </div>
              )}

              {activeModelSupportsTemperature && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p
                      className="flex items-center gap-1.5 text-xs font-medium"
                      style={{ color: "var(--color-agent-on-surface)" }}
                    >
                      Temperature
                      <span
                        title="Controls randomness. Lower values (near 0) make output more focused and deterministic; higher values (near 2) make it more varied and creative. Provider default is 0.7 unless you set one."
                        className="inline-flex cursor-help"
                      >
                        <Icon
                          name="info"
                          className="text-agent-on-surface-variant h-3.5 w-3.5"
                        />
                      </span>
                    </p>
                    <span
                      className="text-xs font-medium tabular-nums"
                      style={{ color: "var(--color-agent-on-surface-variant)" }}
                    >
                      {activeTemperature ?? "default"}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.1}
                    value={activeTemperature ?? 0.7}
                    onChange={(e) =>
                      setTemperature(
                        activeModelPair[0],
                        activeModelPair[1],
                        Number(e.target.value)
                      )
                    }
                    className="w-full accent-[var(--color-agent-primary)]"
                  />
                  <div className="mt-1 flex items-center justify-between">
                    <p
                      className="text-xs"
                      style={{ color: "var(--color-agent-on-surface-variant)" }}
                    >
                      Focused (0) to creative (2).
                    </p>
                    {activeTemperature !== null && (
                      <button
                        onClick={() =>
                          setTemperature(
                            activeModelPair[0],
                            activeModelPair[1],
                            null
                          )
                        }
                        className="text-xs font-medium underline"
                        style={{ color: "var(--color-agent-primary)" }}
                      >
                        Reset to default
                      </button>
                    )}
                  </div>
                </div>
              )}

              {activeModelSupportsTemperature && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p
                      className="flex items-center gap-1.5 text-xs font-medium"
                      style={{ color: "var(--color-agent-on-surface)" }}
                    >
                      Top P
                      <span
                        title="An alternative to temperature — narrows the model to only its most likely next words. Lower values (near 0) are more focused; 1 considers the full range. Provider default is used unless you set one. Usually left alone if you're already adjusting temperature."
                        className="inline-flex cursor-help"
                      >
                        <Icon
                          name="info"
                          className="text-agent-on-surface-variant h-3.5 w-3.5"
                        />
                      </span>
                    </p>
                    <span
                      className="text-xs font-medium tabular-nums"
                      style={{ color: "var(--color-agent-on-surface-variant)" }}
                    >
                      {activeTopP ?? "default"}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={activeTopP ?? 1}
                    onChange={(e) =>
                      setTopP(
                        activeModelPair[0],
                        activeModelPair[1],
                        Number(e.target.value)
                      )
                    }
                    className="w-full accent-[var(--color-agent-primary)]"
                  />
                  <div className="mt-1 flex items-center justify-between">
                    <p
                      className="text-xs"
                      style={{ color: "var(--color-agent-on-surface-variant)" }}
                    >
                      Narrow (0) to full range (1).
                    </p>
                    {activeTopP !== null && (
                      <button
                        onClick={() =>
                          setTopP(activeModelPair[0], activeModelPair[1], null)
                        }
                        className="text-xs font-medium underline"
                        style={{ color: "var(--color-agent-primary)" }}
                      >
                        Reset to default
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
