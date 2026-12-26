"use client";

import { useEffect, useState } from "react";

import { Button, MultiSelect, SurfacePanel } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { setApiKey, getApiKey, deleteApiKey } from "@/lib/keyStorage";
import { validateProviderConnection } from "@/lib/llm/clientLLM";
import {
  clearCustomBaseUrl,
  getCustomBaseUrl,
  getOllamaHost,
  setCustomBaseUrl,
  setOllamaHost as storeOllamaHost,
  validateCustomBaseUrl,
} from "@/lib/llm/customEndpoint";
import { ProviderFactory } from "@/lib/llm/providers";
import { createLogger } from "@/lib/logger";
import { useModelStore } from "@/store/modelStore";
import { ProviderType } from "@/types/llm";

const logger = createLogger("BuiltInAiSection");

const DEFAULT_OLLAMA_HOST = "http://localhost:11434";

function HiddenModels({ provider }: { provider: ProviderType }) {
  const {
    modelsByProvider,
    hiddenModelsByProvider,
    isLoading,
    setHiddenModels,
  } = useModelStore();
  const options = (modelsByProvider[provider] ?? []).filter(
    (m) => m !== "fallback"
  );
  if (options.length === 0) return null;
  return (
    <div>
      <p className="text-agent-on-surface-variant mb-2 text-xs font-medium">
        Hidden models
      </p>
      <MultiSelect
        value={hiddenModelsByProvider[provider] ?? []}
        onChange={(models) => setHiddenModels(provider, models)}
        options={options}
        placeholder={
          isLoading ? "Loading…" : "All models shown — pick any to hide"
        }
        disabled={isLoading}
      />
    </div>
  );
}

export function BuiltInAiSection() {
  const { pushToast } = useToast();
  const { modelsByProvider, loadModels, refreshModels } = useModelStore();

  const [customKey, setCustomKey] = useState("");
  const [customUrl, setCustomUrl] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [savingCustom, setSavingCustom] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [ollamaHost, setOllamaHost] = useState(DEFAULT_OLLAMA_HOST);
  const [savingOllama, setSavingOllama] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadModels();
        const key = await getApiKey(ProviderType.CUSTOM);
        if (cancelled) return;
        setCustomKey(key ?? "");
        setCustomUrl(getCustomBaseUrl());
        setOllamaHost(getOllamaHost() || DEFAULT_OLLAMA_HOST);
      } catch (err) {
        logger.error("Error loading built-in AI settings", { err });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadModels]);

  const urlError = customUrl ? validateCustomBaseUrl(customUrl) : null;
  const customConnected = (modelsByProvider.custom?.length ?? 0) > 0;
  const ollamaConnected = (modelsByProvider.ollama?.length ?? 0) > 0;

  const saveCustom = async (): Promise<boolean> => {
    setSavingCustom(true);
    try {
      setCustomBaseUrl(customUrl);
      await setApiKey(ProviderType.CUSTOM, customKey);
      // The provider instance holds the old URL and key; drop it first.
      ProviderFactory.clearCache();
      await refreshModels(ProviderType.CUSTOM);
      return true;
    } catch (err) {
      logger.error("Error saving API key", { err });
      pushToast({
        title: "Couldn't save API key",
        description:
          "Udaan needs access to your OS keychain to store this securely. If a permission prompt appeared, choose Allow and try again.",
        variant: "error",
      });
      return false;
    } finally {
      setSavingCustom(false);
    }
  };

  const removeCustom = async () => {
    if (
      customKey &&
      !window.confirm(
        "Remove your saved endpoint and API key? You can add them again any time."
      )
    ) {
      return;
    }
    try {
      if (customKey) await deleteApiKey(ProviderType.CUSTOM);
      clearCustomBaseUrl();
      setCustomKey("");
      setCustomUrl("");
      // The provider instance holds the old URL and key; drop it first.
      ProviderFactory.clearCache();
      await refreshModels(ProviderType.CUSTOM);
    } catch (err) {
      logger.error("Error deleting API key", { err });
      pushToast({ title: "Couldn't remove API key", variant: "error" });
    }
  };

  const testCustom = async () => {
    setValidating(true);
    try {
      // Test what is typed, not what was last saved: save first.
      if (customUrl && customKey && !urlError && !(await saveCustom())) {
        return;
      }
      setValidation(await validateProviderConnection(ProviderType.CUSTOM));
    } catch (err) {
      logger.error("Validation error", { err });
      setValidation({
        success: false,
        message: "Failed to validate connection",
      });
    } finally {
      setValidating(false);
    }
  };

  const saveOllamaHost = async () => {
    const host = ollamaHost.trim() || DEFAULT_OLLAMA_HOST;
    setOllamaHost(host);
    setSavingOllama(true);
    try {
      storeOllamaHost(host);
      await refreshModels(ProviderType.OLLAMA);
    } catch (err) {
      logger.error("Error saving Ollama host", { err });
      pushToast({ title: "Couldn't save Ollama host", variant: "error" });
    } finally {
      setSavingOllama(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-agent-on-surface-variant text-sm">
        Only needed if you don&apos;t connect an assistant. Fill in one.
      </p>

      <SurfacePanel divided>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-agent-on-surface text-sm font-semibold">
              OpenAI-compatible endpoint
            </p>
            <span className="text-agent-on-surface-variant text-xs">
              {customConnected ? "Connected" : "Not configured"}
            </span>
          </div>
          <p className="text-agent-on-surface-variant text-xs">
            Any OpenAI-compatible service, e.g. OpenRouter. Your key stays
            encrypted on this device and goes only to this endpoint.
          </p>

          <label className="bg-agent-surface-container flex items-center gap-2 rounded-lg px-3 py-2">
            <span className="text-agent-on-surface-variant shrink-0 text-xs font-medium">
              Base URL
            </span>
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://openrouter.ai/api/v1"
              spellCheck={false}
              className="text-agent-on-surface min-w-0 flex-1 bg-transparent text-xs outline-none"
            />
          </label>
          <p
            className={`text-xs ${urlError ? "text-agent-error" : "text-agent-on-surface-variant"}`}
          >
            {urlError ??
              "The endpoint's OpenAI-compatible base URL — usually ends in /v1."}
          </p>

          <div className="flex items-center gap-2">
            <label className="bg-agent-surface-container flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-2">
              <span className="text-agent-on-surface-variant shrink-0 text-xs font-medium">
                API Key
              </span>
              <input
                type={showKey ? "text" : "password"}
                value={customKey}
                onChange={(e) => setCustomKey(e.target.value)}
                placeholder="Enter API key"
                className="text-agent-on-surface min-w-0 flex-1 bg-transparent text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="text-agent-on-surface-variant shrink-0 text-xs hover:underline"
              >
                {showKey ? "Hide" : "Show"}
              </button>
            </label>
            <Button
              size="sm"
              onClick={saveCustom}
              disabled={savingCustom || !customKey || !!urlError || !customUrl}
            >
              {savingCustom ? "Saving…" : "Save"}
            </Button>
          </div>

          <HiddenModels provider={ProviderType.CUSTOM} />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={testCustom}
              disabled={!customKey || validating || !!urlError}
            >
              {validating ? "Testing…" : "Test connection"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refreshModels(ProviderType.CUSTOM)}
              disabled={!customKey}
            >
              Refresh models
            </Button>
            {(customKey || customUrl) && (
              <Button variant="secondary" size="sm" onClick={removeCustom}>
                Remove
              </Button>
            )}
          </div>
          {validation && (
            <p
              className={`rounded-xl px-3 py-2 text-xs ${validation.success ? "bg-agent-secondary-container text-agent-on-secondary-container" : "bg-agent-error-container text-agent-on-error-container"}`}
            >
              {validation.message}
            </p>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-agent-on-surface text-sm font-semibold">
              Ollama
            </p>
            <span className="text-agent-on-surface-variant flex items-center gap-1.5 text-xs">
              <span
                className={`inline-block h-2 w-2 rounded-full ${ollamaConnected ? "bg-agent-secondary" : "bg-agent-outline"}`}
              />
              {ollamaConnected ? "Connected" : "Not connected"}
            </span>
          </div>
          <p className="text-agent-on-surface-variant text-xs">
            Local models: nothing leaves your machine.
          </p>
          <div className="flex items-center gap-2">
            <label className="bg-agent-surface-container flex min-w-0 flex-1 items-center gap-2 rounded-lg px-3 py-2">
              <span className="text-agent-on-surface-variant shrink-0 text-xs font-medium">
                Host
              </span>
              <input
                type="text"
                value={ollamaHost}
                onChange={(e) => setOllamaHost(e.target.value)}
                onBlur={saveOllamaHost}
                disabled={savingOllama}
                placeholder={DEFAULT_OLLAMA_HOST}
                className="text-agent-on-surface min-w-0 flex-1 bg-transparent text-xs outline-none"
              />
            </label>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refreshModels(ProviderType.OLLAMA)}
            >
              Test connection
            </Button>
          </div>
          <HiddenModels provider={ProviderType.OLLAMA} />
        </div>
      </SurfacePanel>
    </div>
  );
}
