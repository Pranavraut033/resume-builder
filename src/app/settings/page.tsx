"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";

import {
  deleteAllAppData,
  exportAppData,
  importAppData,
} from "@/actions/backup";
import {
  Alert,
  Badge,
  Button,
  Icon,
  Modal,
  PageHeader,
  SegmentedControl,
  SettingsRow,
  SurfacePanel,
} from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { WhatsNewModal } from "@/components/WhatsNewModal";
import { useAppUpdaterContext } from "@/contexts/AppUpdaterContext";
import { useTheme } from "@/contexts/ThemeContext";
import { clearProfileSelection } from "@/hooks/useProfileSelection";
import { IS_APPSTORE } from "@/lib/distribution";
import { downloadFile } from "@/lib/download";
import { openExternalUrl, SUPPORT_URL } from "@/lib/externalLink";
import { isTauriContext } from "@/lib/keyStorage";
import { createLogger } from "@/lib/logger";
import { RELEASE_NOTES } from "@/lib/releaseNotes.generated";
import { resyncSample } from "@/lib/sample/runSampleJob";
import { useModelStore } from "@/store/modelStore";

import packageJson from "../../../package.json";
import { AssistantSection } from "../../components/settings/AssistantSection";
import { BuiltInAiSection } from "../../components/settings/BuiltInAiSection";

const logger = createLogger("SettingsPage");

type SettingsTab = "assistant" | "ai" | "general";

export default function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>("assistant");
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
  // null = dialog closed; otherwise the text typed into it.
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const { error, clearError } = useModelStore();

  useEffect(() => {
    if (!isTauriContext()) return;
    import("@tauri-apps/api/app")
      .then(({ getVersion }) => getVersion())
      .then(setAppVersion)
      .catch(() => {});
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
        // Row ids from before the restore can now belong to other rows.
        await resyncSample();
        clearProfileSelection();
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

  const handleDeleteAll = async () => {
    setIsDeleting(true);
    try {
      await deleteAllAppData();
      // Client-side state too (theme, model picks, drafts); keychain API keys stay.
      localStorage.clear();
      window.location.href = "/";
    } catch (err) {
      logger.error("Error deleting all data", { err });
      setBackupError("Couldn't delete your data. Please try again.");
      setIsDeleting(false);
      setConfirmDelete(null);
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

  return (
    <div className="text-agent-on-surface min-h-full">
      <PageHeader
        title="Settings"
        description="Connect your AI assistant and manage your data. All configurations are stored locally on your device."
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

      <div className="max-w-3xl space-y-4">
        <SegmentedControl<SettingsTab>
          ariaLabel="Settings section"
          value={tab}
          onChange={setTab}
          options={[
            { value: "assistant", label: "Assistant" },
            { value: "ai", label: "Built-in AI" },
            { value: "general", label: "General" },
          ]}
        />

        {tab === "assistant" && <AssistantSection />}

        {tab === "ai" && <BuiltInAiSection />}

        {tab === "general" && (
          <>
            <SurfacePanel divided>
              <SettingsRow
                label="Theme"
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

              {!IS_APPSTORE && (
                <SettingsRow
                  label="Updates"
                  description={`Version ${appVersion}`}
                  control={
                    <div className="flex items-center gap-2">
                      {availableUpdateVersion && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            downloadInstaller(availableUpdateVersion)
                          }
                        >
                          Download installer
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleCheckForUpdates}
                        disabled={
                          checkingForUpdates ||
                          updaterState.status === "checking"
                        }
                      >
                        {checkingForUpdates ||
                        updaterState.status === "checking"
                          ? "Checking..."
                          : "Check for updates"}
                      </Button>
                    </div>
                  }
                />
              )}

              <SettingsRow
                label="Backup"
                description="All your data as one JSON file. Restoring replaces everything and can't be undone."
                control={
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      icon={<Icon name="download" size={14} />}
                      onClick={handleBackup}
                      disabled={isBackingUp}
                    >
                      Download
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Icon name="archiveRestore" size={14} />}
                      onClick={handleRestoreClick}
                      disabled={isRestoring}
                    >
                      Restore…
                    </Button>
                    <input
                      type="file"
                      accept="application/json"
                      ref={fileInputRef}
                      className="hidden"
                      onChange={handleFileChange}
                    />
                  </div>
                }
              />

              <SettingsRow
                label="Delete all data"
                description="Removes every profile, job, resume, letter and setting on this device. Can't be undone."
                control={
                  <Button
                    variant="danger"
                    size="sm"
                    icon={<Icon name="trash2" size={14} />}
                    onClick={() => setConfirmDelete("")}
                  >
                    Delete…
                  </Button>
                }
              />
            </SurfacePanel>
            {/* Credit. Privacy: no toggle, nothing to turn off. */}
            <footer className="text-agent-on-surface-variant flex flex-col items-center gap-2 pt-6 pb-4 text-center text-xs">
              <div className="flex items-center gap-2">
                <Image
                  src="/logo.png"
                  alt=""
                  width={24}
                  height={24}
                  className="rounded-md"
                />
                <span className="text-agent-on-surface text-sm font-semibold">
                  Udaan
                </span>
                <span>v{appVersion}</span>
                <button
                  type="button"
                  onClick={() => setWhatsNewOpen(true)}
                  className="text-agent-primary hover:underline"
                >
                  What&apos;s new
                </button>
              </div>
              <p>
                by Pranav Raut ·{" "}
                <Link
                  href="/settings/licenses"
                  className="text-agent-primary hover:underline"
                >
                  Licenses
                </Link>
              </p>
              <p className="max-w-md">
                Udaan collects nothing. No analytics, no crash reports, no
                account. Your resume text is sent only to the AI you connect,
                when you ask for a generation.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openExternalUrl(SUPPORT_URL)}
              >
                Support Udaan ♥
              </Button>
            </footer>
          </>
        )}
      </div>

      <Modal
        isOpen={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Delete all data?"
        size="sm"
      >
        <div className="space-y-3">
          <p className="text-agent-on-surface-variant text-sm">
            Every profile, job, resume, cover letter and setting on this device
            is removed for good. Download a backup first if you might want it
            back. Type{" "}
            <strong className="text-agent-on-surface">CONFIRM</strong> to
            continue.
          </p>
          <input
            autoFocus
            value={confirmDelete ?? ""}
            onChange={(e) => setConfirmDelete(e.target.value)}
            aria-label="Type CONFIRM to delete all data"
            placeholder="CONFIRM"
            className="border-agent-outline-variant bg-agent-surface-lowest text-agent-on-surface focus:border-agent-error w-full rounded-lg border px-3 py-2 font-mono text-sm focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="danger"
              size="sm"
              // ponytail: exact, case-sensitive match is the whole safeguard.
              disabled={confirmDelete !== "CONFIRM" || isDeleting}
              onClick={handleDeleteAll}
            >
              {isDeleting ? "Deleting…" : "Delete everything"}
            </Button>
          </div>
        </div>
      </Modal>

      <WhatsNewModal
        isOpen={whatsNewOpen}
        onClose={() => setWhatsNewOpen(false)}
        entries={RELEASE_NOTES}
      />
    </div>
  );
}
