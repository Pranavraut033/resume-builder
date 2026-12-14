"use client";

import Link from "next/link";
import { useState, useEffect, useRef } from "react";

import { exportAppData, importAppData } from "@/actions/backup";
import {
  Alert,
  Badge,
  Button,
  Modal,
  MultiSelect,
  PageHeader,
  PageSection,
  SegmentedControl,
  SettingsRow,
  SurfacePanel,
  Toggle,
} from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { WhatsNewModal } from "@/components/WhatsNewModal";
import { useAppUpdaterContext } from "@/contexts/AppUpdaterContext";
import { useTheme } from "@/contexts/ThemeContext";
import { downloadFile } from "@/lib/download";
import { openExternalUrl, SUPPORT_URL } from "@/lib/externalLink";
import {
  setApiKey,
  getApiKey,
  deleteApiKey,
  isTauriContext,
} from "@/lib/keyStorage";
import { validateProviderConnection } from "@/lib/llm/clientLLM";
import {
  clearCustomBaseUrl,
  getCustomBaseUrl,
  setCustomBaseUrl,
  validateCustomBaseUrl,
} from "@/lib/llm/customEndpoint";
import { PROVIDER_ICONS, PROVIDER_INFO } from "@/lib/llm/providerMetaInfo";
import { getAvailableProviders } from "@/lib/llm/providers";
import { createLogger } from "@/lib/logger";
import {
  startMcpServer,
  stopMcpServer,
  getMcpServerStatus,
  getMcpStdioCommand,
  MCP_SERVER_PORT,
  McpStdioCommand,
} from "@/lib/mcpServer";
import { RELEASE_NOTES } from "@/lib/releaseNotes.generated";
import { useMcpServerStore } from "@/store/mcpServerStore";
import { useModelStore } from "@/store/modelStore";
import { ProviderType } from "@/types/llm";

import packageJson from "../../../package.json";
import { EmailTrackingSettings } from "../../components/settings/EmailTrackingSettings";
import { ProviderCard } from "../../components/settings/ProviderCard";

const PLUGIN_INSTALL_COMMANDS = `/plugin marketplace add Pranavraut033/udaan-plugin
/plugin install udaan@udaan`;

const logger = createLogger("SettingsPage");

export default function SettingsPage() {
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [savingProvider, setSavingProvider] = useState<string | null>(null);
  const [validatingProvider, setValidatingProvider] = useState<string | null>(
    null
  );
  const [validationResults, setValidationResults] = useState<
    Record<string, { success: boolean; message: string }>
  >({});
  const [ollamaHost, setOllamaHost] = useState("http://localhost:11434");
  const [savingOllamaHost, setSavingOllamaHost] = useState(false);
  const [customBaseUrl, setCustomBaseUrlState] = useState("");
  const { theme, setTheme } = useTheme();
  const { pushToast } = useToast();
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    state: updaterState,
    checkForUpdates,
    downloadInstaller,
  } = useAppUpdaterContext();
  const [checkingForUpdates, setCheckingForUpdates] = useState(false);
  // The updater compares tauri.conf.json's version, not package.json's — read
  // the real running build's version so this can never disagree with it.
  const [appVersion, setAppVersion] = useState(packageJson.version);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);

  const { enabled: mcpEnabled, setEnabled: setMcpEnabled } =
    useMcpServerStore();
  const [mcpRunning, setMcpRunning] = useState(false);
  const [mcpPending, setMcpPending] = useState(false);
  const [mcpConfigCopied, setMcpConfigCopied] = useState(false);
  const [mcpStdioCommand, setMcpStdioCommand] =
    useState<McpStdioCommand | null>(null);
  const [pluginCmdCopied, setPluginCmdCopied] = useState(false);

  // Providers the user has explicitly opened via "Add provider" this
  // session, even before a key is saved — so the card doesn't disappear the
  // moment they click into it. Not persisted: a card with no saved key is
  // meant to fall back out of view on reload.
  const [addedProviders, setAddedProviders] = useState<Set<ProviderType>>(
    new Set()
  );
  const [providerPickerOpen, setProviderPickerOpen] = useState(false);

  useEffect(() => {
    if (!isTauriContext()) return;
    import("@tauri-apps/api/app")
      .then(({ getVersion }) => getVersion())
      .then(setAppVersion)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isTauriContext()) return;
    let cancelled = false;
    getMcpServerStatus()
      .then((running) => {
        if (!cancelled) setMcpRunning(running);
      })
      .catch((err) => {
        logger.error("Error checking MCP server status", { err });
      });
    // Rejects in dev (nothing bundled under `resources/next/mcp/` outside a
    // release build) — mcpStdioCommand just stays null, and the snippet
    // below falls back to the repo-clone / `npm run mcp` instructions.
    getMcpStdioCommand()
      .then((command) => {
        if (!cancelled) setMcpStdioCommand(command);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Known-newer version to offer a manual DMG/installer download for, when
  // one exists — undefined otherwise (e.g. still idle/checking, or a plain
  // network-error check with no version attached).
  const availableUpdateVersion =
    updaterState.status === "available"
      ? updaterState.update.version
      : updaterState.status === "error"
        ? updaterState.version
        : undefined;

  const handleCheckForUpdates = async () => {
    setCheckingForUpdates(true);
    await checkForUpdates();
  };

  useEffect(() => {
    if (!checkingForUpdates || updaterState.status === "checking") return;
    setCheckingForUpdates(false);
    if (updaterState.status === "idle") {
      pushToast({ title: "You're up to date", variant: "success" });
    }
  }, [checkingForUpdates, updaterState, pushToast]);

  const {
    modelsByProvider,
    hiddenModelsByProvider,
    error,
    isLoading,
    loadModels,
    refreshModels,
    clearError,
    setHiddenModels,
    activeModelPair,
  } = useModelStore();

  const loadData = async () => {
    try {
      await loadModels();
      const providers = getAvailableProviders();
      const entries = await Promise.all(
        providers.map(
          async (provider): Promise<[string, string | null]> => [
            provider.type,
            await getApiKey(provider.type),
          ]
        )
      );
      const loadedKeys: Record<string, string> = {};
      for (const [type, key] of entries) {
        if (key) loadedKeys[type] = key;
      }
      setKeys(loadedKeys);
      setOllamaHost(
        loadedKeys[ProviderType.OLLAMA] || "http://localhost:11434"
      );
      setCustomBaseUrlState(getCustomBaseUrl());
    } catch (err) {
      logger.error("Error loading data", { err });
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadModels]);

  const handleSaveKey = async (providerType: string) => {
    setSavingProvider(providerType);
    try {
      if (providerType === ProviderType.CUSTOM) {
        setCustomBaseUrl(customBaseUrl);
      }
      await setApiKey(providerType, keys[providerType] || "");
      await refreshModels();
    } catch (err) {
      logger.error("Error saving API key", { err });
      pushToast({
        title: "Couldn't save API key",
        description:
          "Udaan needs access to your OS keychain to store this securely. If a permission prompt appeared, choose Allow and try again.",
        variant: "error",
      });
    } finally {
      setSavingProvider(null);
    }
  };

  const handleDeleteProvider = async (providerType: ProviderType) => {
    if (
      keys[providerType] &&
      !window.confirm(
        `Remove your saved ${PROVIDER_INFO[providerType].name} API key? You can add it again any time.`
      )
    ) {
      return;
    }
    try {
      if (keys[providerType]) await deleteApiKey(providerType);
      if (providerType === ProviderType.CUSTOM) {
        clearCustomBaseUrl();
        setCustomBaseUrlState("");
      }
      setKeys((prev) => {
        const next = { ...prev };
        delete next[providerType];
        return next;
      });
      setAddedProviders((prev) => {
        const next = new Set(prev);
        next.delete(providerType);
        return next;
      });
    } catch (err) {
      logger.error("Error deleting API key", { err });
      pushToast({ title: "Couldn't remove API key", variant: "error" });
    }
  };

  const handleSaveOllamaHost = async () => {
    const host = ollamaHost.trim() || "http://localhost:11434";
    setOllamaHost(host);
    setSavingOllamaHost(true);
    try {
      await setApiKey(ProviderType.OLLAMA, host);
      await refreshModels(ProviderType.OLLAMA);
    } catch (err) {
      logger.error("Error saving Ollama host", { err });
      pushToast({ title: "Couldn't save Ollama host", variant: "error" });
    } finally {
      setSavingOllamaHost(false);
    }
  };

  const handleValidate = async (providerType: ProviderType) => {
    setValidatingProvider(providerType);
    try {
      const result = await validateProviderConnection(providerType);
      setValidationResults((prev) => ({
        ...prev,
        [providerType]: result,
      }));
      logger.info("Validation result", { providerType, result });
      // Clear validation message after 5 seconds
      setTimeout(() => {
        setValidationResults((prev) => {
          const updated = { ...prev };
          delete updated[providerType];
          return updated;
        });
      }, 5000);
    } catch (err) {
      logger.error("Validation error", { err });
      setValidationResults((prev) => ({
        ...prev,
        [providerType]: {
          success: false,
          message: "Failed to validate connection",
        },
      }));
    } finally {
      setValidatingProvider(null);
    }
  };

  const handleBackup = async () => {
    setIsBackingUp(true);
    setBackupError(null);
    try {
      const backup = await exportAppData();
      downloadFile(
        `resume-builder-backup-${new Date().toISOString().slice(0, 10)}.json`,
        JSON.stringify(backup, null, 2),
        "application/json"
      );
      pushToast({ title: "Backup downloaded", variant: "success" });
    } catch (err) {
      logger.error("Error exporting backup", { err });
      setBackupError("Failed to download backup. Please try again.");
    } finally {
      setIsBackingUp(false);
    }
  };

  const restoreFromText = async (text: string) => {
    setBackupError(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (parseErr) {
      logger.error("Error parsing backup file", { parseErr });
      setBackupError("That file isn't valid JSON.");
      return;
    }

    if (
      !window.confirm(
        "This will replace all current data and cannot be undone. Continue?"
      )
    ) {
      return;
    }

    setIsRestoring(true);
    try {
      const result = await importAppData(parsed);
      if (result.success) {
        pushToast({ title: "Backup restored", variant: "success" });
        window.location.reload();
      } else {
        setBackupError(result.error || "Failed to restore backup.");
      }
    } catch (err) {
      logger.error("Error restoring backup", { err });
      setBackupError("Failed to restore backup. Please try again.");
    } finally {
      setIsRestoring(false);
    }
  };

  const handleRestoreClick = async () => {
    if (isTauriContext()) {
      try {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const { readTextFile } = await import("@tauri-apps/plugin-fs");
        const path = await open({
          multiple: false,
          directory: false,
          filters: [{ name: "Backup", extensions: ["json"] }],
        });
        if (!path || Array.isArray(path)) return;
        const text = await readTextFile(path);
        await restoreFromText(text);
      } catch (err) {
        logger.error("Error opening backup file", { err });
        setBackupError("Failed to open backup file. Please try again.");
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await restoreFromText(await file.text());
    } finally {
      e.target.value = "";
    }
  };

  const handleMcpToggle = async (next: boolean) => {
    setMcpPending(true);
    try {
      if (next) {
        await startMcpServer();
        setMcpRunning(true);
        setMcpEnabled(true);
      } else {
        await stopMcpServer();
        setMcpRunning(false);
        setMcpEnabled(false);
      }
    } catch (err) {
      logger.error("Error toggling MCP server", { err });
      pushToast({
        title: next ? "Couldn't start MCP server" : "Couldn't stop MCP server",
        description:
          err instanceof Error
            ? err.message
            : "Please try again, and check $APPDATA/logs/mcp.log for details.",
        variant: "error",
      });
    } finally {
      setMcpPending(false);
    }
  };

  // Points at THIS install's own bundled Node + stdio.js when available
  // (built app) — no repo clone or system Node needed. Falls back to the
  // dev workflow (this repo checked out, `npm run mcp`) only when running
  // under `tauri dev`, where nothing is bundled yet.
  const claudeDesktopConfigSnippet = JSON.stringify(
    {
      mcpServers: {
        "resume-builder": mcpStdioCommand
          ? {
              command: mcpStdioCommand.nodePath,
              args: [mcpStdioCommand.stdioPath],
              env: { DATABASE_URL: mcpStdioCommand.databaseUrl },
            }
          : {
              command: "npm",
              args: ["run", "mcp"],
              cwd: "<path to your resume-builder repo checkout>",
            },
      },
    },
    null,
    2
  );

  const handleCopyMcpConfig = async () => {
    try {
      await navigator.clipboard.writeText(claudeDesktopConfigSnippet);
      setMcpConfigCopied(true);
      setTimeout(() => setMcpConfigCopied(false), 2000);
    } catch (err) {
      logger.error("Error copying MCP config snippet", { err });
      pushToast({ title: "Couldn't copy to clipboard", variant: "error" });
    }
  };

  const handleCopyPluginCommands = async () => {
    try {
      await navigator.clipboard.writeText(PLUGIN_INSTALL_COMMANDS);
      setPluginCmdCopied(true);
      setTimeout(() => setPluginCmdCopied(false), 2000);
    } catch (err) {
      logger.error("Error copying plugin install commands", { err });
      pushToast({ title: "Couldn't copy to clipboard", variant: "error" });
    }
  };

  // Only the 10 builtins + the managed provider are ever registered (see
  // providers/factory.ts), so narrowing the package's open ProviderId back
  // to our closed enum is safe.
  const cloudProviders = getAvailableProviders().filter(
    (p) => p.requiresAuth && !p.isLocal
  ) as (Omit<ReturnType<typeof getAvailableProviders>[number], "type"> & {
    type: ProviderType;
  })[];

  // Only providers with a saved key, or ones opened via "Add provider" this
  // session — the long tail stays behind the picker instead of always
  // rendering all 10 cards.
  const visibleProviders = cloudProviders.filter(
    (p) => keys[p.type] || addedProviders.has(p.type)
  );
  const unconfiguredProviders = cloudProviders.filter(
    (p) => !visibleProviders.includes(p)
  );

  return (
    <div className="text-agent-on-surface min-h-full">
      <PageHeader
        title="Settings"
        description="Configure your intelligent drafting engine. All configurations are stored locally on your device."
        badge={
          <Badge
            icon={
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
              </svg>
            }
          >
            Stored Locally &amp; Encrypted
          </Badge>
        }
      />

      {error && (
        <Alert variant="error" onDismiss={clearError}>
          Error loading models: {error}
        </Alert>
      )}

      {backupError && (
        <Alert variant="error" onDismiss={() => setBackupError(null)}>
          {backupError}
        </Alert>
      )}

      <div className="space-y-8">
        <PageSection title="Your AI">
          <SurfacePanel stack>
            <SettingsRow
              label={
                activeModelPair
                  ? `Using: ${activeModelPair[0] === ProviderType.MANUAL ? "copy-paste with any chat app" : `${activeModelPair[0]} · ${activeModelPair[1]}`}`
                  : "No AI connected yet"
              }
              description="Use the ChatGPT, Claude or Gemini subscription you already pay for. No API key needed."
              control={
                <Link href="/settings/mcp">
                  <Button size="sm">Connect your AI</Button>
                </Link>
              }
            />
          </SurfacePanel>
        </PageSection>

        {/* MCP Server — desktop-only, spawns/kills the bundled MCP server */}
        {isTauriContext() && (
          <PageSection title="MCP Server">
            <SurfacePanel stack>
              <SettingsRow
                label="External AI Access (MCP Server)"
                description="Let an AI assistant you already use (e.g. Claude Desktop, Codex) drive this app's resume flows using your own subscription instead of an API key. Off by default."
                control={
                  <Toggle
                    checked={mcpRunning}
                    onChange={(checked) => handleMcpToggle(checked)}
                    disabled={mcpPending}
                    label="MCP Server"
                  />
                }
              />

              {/* mcpEnabled (persisted intent) vs. mcpRunning (live process
                  state) can disagree if autostart failed on launch — an
                  update that stranded a port, a slow cold start, etc. Make
                  that distinct from "the user turned it off", which looks
                  identical if the toggle only reflects mcpRunning. */}
              {mcpEnabled && !mcpRunning && !mcpPending && (
                <div className="bg-agent-error-container flex items-center justify-between gap-3 rounded-xl px-4 py-3">
                  <p className="text-agent-on-error-container text-sm">
                    This is turned on but isn&apos;t currently running — likely
                    a startup failure. Check{" "}
                    <code className="font-mono">$APPDATA/logs/mcp.log</code> for
                    details.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleMcpToggle(true)}
                  >
                    Retry
                  </Button>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-agent-on-surface text-sm font-medium">
                    Claude Code plugin
                  </p>
                  <div className="flex items-center gap-3">
                    <Link
                      href="/settings/mcp"
                      className="text-agent-primary text-sm underline"
                    >
                      Manual setup
                    </Link>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleCopyPluginCommands}
                    >
                      {pluginCmdCopied ? "Copied" : "Copy"}
                    </Button>
                  </div>
                </div>
                <pre className="bg-agent-surface-container text-agent-on-surface min-w-0 overflow-x-auto rounded-lg p-3 text-xs">
                  <code>{PLUGIN_INSTALL_COMMANDS}</code>
                </pre>
                <p className="text-agent-on-surface-variant text-xs">
                  Run these in Claude Code (or any plugin-aware host). Works
                  even while this app is closed — it only needs to have been
                  launched once.
                </p>
              </div>

              {mcpRunning && (
                <div className="bg-agent-surface-container space-y-3 rounded-xl px-4 py-3">
                  <p className="text-agent-on-surface text-sm">
                    Running on{" "}
                    <code className="text-agent-primary font-mono">
                      http://127.0.0.1:{MCP_SERVER_PORT}
                    </code>
                  </p>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <p className="text-agent-on-surface-variant text-xs font-semibold tracking-wider uppercase">
                        Config file snippet
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleCopyMcpConfig}
                      >
                        {mcpConfigCopied ? "Copied" : "Copy"}
                      </Button>
                    </div>
                    <pre className="bg-agent-surface text-agent-on-surface min-w-0 overflow-x-auto rounded-lg p-3 text-xs">
                      <code>{claudeDesktopConfigSnippet}</code>
                    </pre>
                    <p className="text-agent-on-surface-variant mt-2 text-xs">
                      {mcpStdioCommand
                        ? "Points at this install's own bundled Node — no separate install needed."
                        : "No bundled entrypoint found (expected only in a dev build) — falling back to the repo-checkout dev workflow."}{" "}
                      Paste this into whichever assistant you&apos;re connecting
                      — the format is the same one Claude Desktop uses.
                    </p>
                  </div>
                </div>
              )}
            </SurfacePanel>
          </PageSection>
        )}

        {/* API keys are the advanced path — most people connect a chat
            subscription above. Open by default for anyone already using keys. */}
        <details open={visibleProviders.length > 0} className="group space-y-8">
          <summary className="text-agent-on-surface cursor-pointer text-lg font-semibold">
            Advanced: use your own API key
          </summary>
          {/* Cloud LLM Providers — no SurfacePanel wrapper: each ProviderCard
            already carries its own surface background/padding, so nesting
            them in another surface-low p-5 panel just doubled the padding
            around the whole grid without adding anything visually. */}
          <PageSection title="Cloud LLM Providers">
            <div className="space-y-4">
              {visibleProviders.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {visibleProviders.map((provider) => {
                    return (
                      <ProviderCard
                        key={provider.type}
                        providerType={provider.type}
                        apiKey={keys[provider.type] || ""}
                        onApiKeyChange={(v) =>
                          setKeys((prev) => ({ ...prev, [provider.type]: v }))
                        }
                        baseUrl={customBaseUrl}
                        baseUrlError={
                          provider.type === ProviderType.CUSTOM && customBaseUrl
                            ? validateCustomBaseUrl(customBaseUrl)
                            : null
                        }
                        onBaseUrlChange={setCustomBaseUrlState}
                        onSave={() => handleSaveKey(provider.type)}
                        onValidate={() => handleValidate(provider.type)}
                        onDelete={() => handleDeleteProvider(provider.type)}
                        isSaving={savingProvider === provider.type}
                        isValidating={validatingProvider === provider.type}
                        validationMessage={
                          validationResults[provider.type]?.message ?? ""
                        }
                        validationSuccess={
                          validationResults[provider.type]?.success ?? null
                        }
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-agent-on-surface-variant text-sm">
                  No providers configured yet. Add one to start generating with
                  your own API key.
                </p>
              )}
              {unconfiguredProviders.length > 0 && (
                <div className="flex justify-start">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setProviderPickerOpen(true)}
                  >
                    Add provider
                  </Button>
                </div>
              )}
            </div>
          </PageSection>

          <Modal
            isOpen={providerPickerOpen}
            onClose={() => setProviderPickerOpen(false)}
            title="Add a provider"
            size="sm"
          >
            <div className="space-y-2">
              {unconfiguredProviders.map((provider) => {
                const Icon = PROVIDER_ICONS[provider.type];
                const meta = PROVIDER_INFO[provider.type];
                return (
                  <button
                    key={provider.type}
                    type="button"
                    onClick={() => {
                      setAddedProviders((prev) =>
                        new Set(prev).add(provider.type)
                      );
                      setProviderPickerOpen(false);
                    }}
                    className="hover:bg-agent-surface-container flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors"
                  >
                    <Icon className="size-5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-agent-on-surface text-sm font-medium">
                        {meta.name}
                      </p>
                      {meta.description && (
                        <p className="text-agent-on-surface-variant truncate text-xs">
                          {meta.description}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </Modal>

          <WhatsNewModal
            isOpen={whatsNewOpen}
            onClose={() => setWhatsNewOpen(false)}
            entries={RELEASE_NOTES}
          />

          {/* Local LLM — Ollama */}
          <PageSection title="Local LLM">
            <SurfacePanel>
              <p className="text-agent-on-surface-variant text-sm leading-relaxed">
                Connect to Ollama for 100% private, air-gapped processing. No
                data ever leaves your machine when using local models.
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Status */}
                <div className="bg-agent-surface-container rounded-xl px-4 py-3">
                  <p className="text-agent-on-surface-variant mb-2 text-xs font-semibold tracking-wider uppercase">
                    Status
                  </p>
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{
                        background: modelsByProvider.ollama?.length
                          ? "var(--color-agent-secondary)"
                          : "var(--color-agent-outline)",
                      }}
                    />
                    <span className="text-agent-on-surface text-sm font-medium">
                      {modelsByProvider.ollama?.length
                        ? "Ollama Service Detected"
                        : "Ollama Not Connected"}
                    </span>
                  </div>
                </div>

                {/* Host URL */}
                <div className="bg-agent-surface-container rounded-xl px-4 py-3">
                  <p className="text-agent-on-surface-variant mb-2 text-xs font-semibold tracking-wider uppercase">
                    Host URL
                  </p>
                  <input
                    type="text"
                    value={ollamaHost}
                    onChange={(e) => setOllamaHost(e.target.value)}
                    onBlur={handleSaveOllamaHost}
                    disabled={savingOllamaHost}
                    placeholder="http://localhost:11434"
                    className="text-agent-on-surface w-full bg-transparent text-sm outline-none"
                  />
                </div>
              </div>

              {(modelsByProvider.ollama?.length ?? 0) > 0 && (
                <div>
                  <p className="text-agent-on-surface-variant mb-2 text-xs font-medium">
                    Hidden models
                  </p>
                  <MultiSelect
                    value={hiddenModelsByProvider.ollama ?? []}
                    onChange={(models) =>
                      setHiddenModels(ProviderType.OLLAMA, models)
                    }
                    options={modelsByProvider.ollama ?? []}
                    placeholder={
                      isLoading
                        ? "Loading…"
                        : "All models shown — pick any to hide"
                    }
                    disabled={isLoading}
                  />
                </div>
              )}

              <div className="mt-3 flex justify-end">
                <Button
                  variant="gradient"
                  size="sm"
                  onClick={() => refreshModels(ProviderType.OLLAMA)}
                  icon={
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <polyline points="13 2 13 9 20 9" />
                      <polyline points="11 22 11 15 4 15" />
                      <path d="M2 11.5A10 10 0 0 1 20.5 8" />
                      <path d="M22 12.5A10 10 0 0 1 3.5 16" />
                    </svg>
                  }
                >
                  Test Connection
                </Button>
              </div>
            </SurfacePanel>
          </PageSection>
        </details>

        {/* Email & Job Application Tracking */}
        <EmailTrackingSettings />

        {/* Security Architecture */}
        <PageSection
          title="Security Architecture"
          icon={
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z" />
            </svg>
          }
        >
          <SurfacePanel>
            <p className="text-agent-on-surface-variant text-sm leading-relaxed">
              Your API keys are encrypted with AES-256-GCM using a unique
              encryption key generated for your device and stored in your
              operating system&apos;s secure keychain before being written to
              disk locally. Our &ldquo;Local-First&rdquo; philosophy ensures
              that Udaan operates as a sovereign vault for your professional
              identity.
            </p>
            <ul className="space-y-2.5">
              {[
                "AES-256-GCM Encrypted Storage",
                "Per-Device Key in Your OS Keychain",
                "Keys Never Leave Your Device",
                "Process-Isolated Security Sprites",
              ].map((feature) => (
                <li key={feature} className="flex items-center gap-2.5 text-sm">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="text-agent-secondary shrink-0"
                  >
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                  </svg>
                  <span className="text-agent-on-surface">{feature}</span>
                </li>
              ))}
            </ul>
          </SurfacePanel>
        </PageSection>

        {/* Backup & Restore */}
        <PageSection title="Backup & Restore">
          <SurfacePanel stack>
            <SettingsRow
              label="Download Backup"
              description="Download all your data as a JSON file"
              control={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleBackup}
                  disabled={isBackingUp}
                >
                  Download Backup
                </Button>
              }
            />

            <SettingsRow
              label="Restore from File"
              description="Replaces all current data with the contents of a backup file. This cannot be undone."
              control={
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleRestoreClick}
                    disabled={isRestoring}
                  >
                    Restore from File…
                  </Button>
                  <input
                    type="file"
                    accept="application/json"
                    ref={fileInputRef}
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </>
              }
            />
          </SurfacePanel>
        </PageSection>

        {/* General Preferences */}
        <PageSection title="General Preferences">
          <SurfacePanel stack>
            {/* Interface Theme */}
            <SettingsRow
              label="Interface Theme"
              description="Switch between Light and Dark mode"
              control={
                <SegmentedControl
                  ariaLabel="Theme"
                  value={theme}
                  onChange={setTheme}
                  options={[
                    {
                      value: "light" as const,
                      label: "Light",
                      icon: (
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        >
                          <circle cx="12" cy="12" r="5" />
                          <line x1="12" y1="1" x2="12" y2="3" />
                          <line x1="12" y1="21" x2="12" y2="23" />
                          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                          <line x1="1" y1="12" x2="3" y2="12" />
                          <line x1="21" y1="12" x2="23" y2="12" />
                          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                        </svg>
                      ),
                    },
                    {
                      value: "dark" as const,
                      label: "Dark",
                      icon: (
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                        </svg>
                      ),
                    },
                    {
                      value: "system" as const,
                      label: "System",
                      icon: (
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="2" y="3" width="20" height="14" rx="2" />
                          <line x1="8" y1="21" x2="16" y2="21" />
                          <line x1="12" y1="17" x2="12" y2="21" />
                        </svg>
                      ),
                    },
                  ]}
                />
              }
            />

            {/* Privacy — there's no toggle here because there's nothing to
                turn off: no analytics, no crash reports, nothing collected. */}
            <div className="bg-agent-surface-container rounded-xl px-4 py-3">
              <p className="text-agent-on-surface-variant text-sm leading-relaxed">
                Udaan collects nothing. No analytics, no crash reports, no
                account. Your resume text is sent only to the AI provider you
                configure, when you ask for a generation.
              </p>
            </div>

            <div className="bg-agent-surface-container flex items-center justify-between rounded-xl px-4 py-3">
              <span className="text-agent-on-surface-variant text-sm">
                Udaan is free. If it helped you land interviews, you can chip
                in.
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openExternalUrl(SUPPORT_URL)}
              >
                Support Udaan ♥
              </Button>
            </div>

            {/* Version */}
            <div className="bg-agent-surface-container flex items-center justify-between rounded-xl px-4 py-3">
              <span className="text-agent-on-surface-variant text-sm">
                Version {appVersion}{" "}
                <button
                  type="button"
                  onClick={() => setWhatsNewOpen(true)}
                  className="text-agent-primary hover:underline"
                >
                  What&apos;s new
                </button>
              </span>
              <div className="flex items-center gap-2">
                {availableUpdateVersion && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => downloadInstaller(availableUpdateVersion)}
                  >
                    Download installer
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCheckForUpdates}
                  disabled={
                    checkingForUpdates || updaterState.status === "checking"
                  }
                >
                  {checkingForUpdates || updaterState.status === "checking"
                    ? "Checking..."
                    : "Check for Updates"}
                </Button>
              </div>
            </div>

            {/* About / Legal */}
            <div className="bg-agent-surface-container flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3">
              <span className="text-agent-on-surface-variant text-sm">
                Udaan by Pranav Raut
              </span>
              <div className="flex gap-4 text-sm">
                <Link
                  href="/settings/licenses"
                  className="text-agent-primary hover:underline"
                >
                  License
                </Link>
                <Link
                  href="/settings/licenses"
                  className="text-agent-primary hover:underline"
                >
                  Third-Party Licenses
                </Link>
              </div>
            </div>
          </SurfacePanel>
        </PageSection>
      </div>
    </div>
  );
}
