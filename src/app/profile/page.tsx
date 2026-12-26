"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { getDefaultCustomization } from "@/actions/job";
import {
  deleteProfile,
  getAllProfiles,
  ProfileSummary,
  updateProfile,
} from "@/actions/profile";
import { CreateProfileModal } from "@/components/CreateProfileModal";
import { DocumentCanvas } from "@/components/job-v2/DocumentCanvas";
import { BaseProfileIntro } from "@/components/profile/BaseProfileIntro";
import { DefaultTemplatePanel } from "@/components/profile/DefaultTemplatePanel";
import { ImportJsonModal } from "@/components/profile/ImportJsonModal";
import { ImportResumeModal } from "@/components/profile/ImportResumeModal";
import { ProfileAuditPanel } from "@/components/profile/ProfileAuditPanel";
import { ProfileSwitcher } from "@/components/profile/ProfileSwitcher";
import { ResumeRulesPanel } from "@/components/profile/ResumeRulesPanel";
import { UndoRedoButtons } from "@/components/profile/UndoRedoButtons";
import { UnsavedChangesGuard } from "@/components/profile/UnsavedChangesGuard";
import { ProfileActionButtons } from "@/components/ProfileActionButtons";
import { FallbackState } from "@/components/ui";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { ProfileCanvasProvider } from "@/contexts/ProfileCanvasProvider";
import { useProfileQuery } from "@/hooks/useProfileQuery";
import { useProfileSelection } from "@/hooks/useProfileSelection";
import { comparableProfile } from "@/lib";
import { downloadFile } from "@/lib/download";
import { createLogger } from "@/lib/logger";
import { generateResumeTXT } from "@/lib/txtExport";
import {
  DEFAULT_CUSTOMIZATION,
  SanitizedCustomization,
} from "@/types/customization";
import { ResumeJSON } from "@/types/resume";

const logger = createLogger("ProfilePage");

const AUTOSAVE_MS = 800;

type SaveState = "saved" | "pending" | "saving" | "error";

interface ProfileEditorProps {
  profileId: number;
  initial: ResumeJSON;
  look: SanitizedCustomization;
  profiles: ProfileSummary[];
  onSelect: (id: number) => void;
  onNewProfile: () => void;
}

/**
 * One profile on the document canvas, autosaved. Mounted per profile id, so
 * unmount (profile switch, navigation) is the "flush before switching" point
 * and a pending save always goes to the id it was made for.
 */
function ProfileEditor({
  profileId,
  initial,
  look,
  profiles,
  onSelect,
  onNewProfile,
}: ProfileEditorProps) {
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  // `n` remounts the provider (fresh history) when an import or a change made
  // elsewhere replaces the resume.
  const [seed, setSeed] = useState({ resume: initial, n: 0 });
  const latest = useRef(initial);
  const pending = useRef<ResumeJSON | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saving = useRef(false);
  const toasted = useRef(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHeaderSlot(document.getElementById("page-header-slot"));
  }, []);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showImportJsonModal, setShowImportJsonModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    // A save in flight re-runs flush for whatever is pending when it ends.
    if (saving.current) return;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    saving.current = true;
    setSaveState("saving");
    let ok = false;
    try {
      await updateProfile(profileId, next);
      ok = true;
      toasted.current = false;
      setSaveState(pending.current ? "pending" : "saved");
      void queryClient.invalidateQueries({ queryKey: ["profiles"] });
      // Also drops a refetch that read the row before this save.
      void queryClient.invalidateQueries({ queryKey: ["profile", profileId] });
    } catch (error) {
      logger.error("Error saving profile", { error });
      pending.current ??= next; // keep it so Retry / the next edit saves it
      setSaveState("error");
      if (!toasted.current) {
        toasted.current = true;
        pushToast({
          title: "Couldn't save your profile",
          description: error instanceof Error ? error.message : undefined,
          variant: "error",
        });
      }
    } finally {
      saving.current = false;
    }
    if (ok && pending.current) void flush();
  }, [profileId, queryClient, pushToast]);

  // Flush on unmount (profile switch, leaving the page).
  useEffect(
    () => () => {
      void flush();
    },
    [flush]
  );

  const handleChange = useCallback(
    (next: ResumeJSON) => {
      const previous = latest.current;
      latest.current = next;
      // A bullet list commits on every blur. Saving an unchanged copy could
      // overwrite a newer row whose refetch is still on its way.
      if (
        !pending.current &&
        !saving.current &&
        comparableProfile(next) === comparableProfile(previous)
      )
        return;
      pending.current = next;
      setSaveState("pending");
      // Keep the cache current so coming back to this profile seeds fresh data.
      queryClient.setQueryData(
        ["profile", profileId],
        (old: (ResumeJSON & { label: string }) | null | undefined) =>
          old ? { ...next, label: old.label } : old
      );
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, AUTOSAVE_MS);
    },
    [flush, profileId, queryClient]
  );

  // Adopt a profile that changed elsewhere (an assistant, another window), or
  // the next edit here would save this page's old copy over it.
  useEffect(() => {
    if (pending.current || saving.current) return;
    if (comparableProfile(initial) === comparableProfile(latest.current))
      return;
    latest.current = initial;
    setSeed((s) => ({ resume: initial, n: s.n + 1 }));
  }, [initial]);

  const handleImport = (imported: ResumeJSON) => {
    setSeed((s) => ({ resume: imported, n: s.n + 1 }));
    handleChange(imported);
  };

  const exportAs = (ext: "json" | "txt") => {
    try {
      downloadFile(
        `profile-${new Date().toISOString().split("T")[0]}.${ext}`,
        ext === "json"
          ? JSON.stringify(latest.current, null, 2)
          : generateResumeTXT(latest.current),
        "text/plain"
      );
    } catch (error) {
      logger.error("Error exporting profile", { error });
      pushToast({
        title: "Export failed",
        description: "Error exporting profile.",
        variant: "error",
      });
    }
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    setDeleting(true);
    try {
      const result = await deleteProfile(profileId);
      if (!result.success) {
        pushToast({
          title: result.error ?? "Cannot delete profile",
          variant: "error",
        });
        return;
      }
      // Nothing left to save: drop it so the unmount flush skips a gone row.
      clearTimeout(timer.current);
      pending.current = null;
      const other = profiles.find((p) => p.id !== profileId);
      if (other) onSelect(other.id);
      void queryClient.invalidateQueries({ queryKey: ["profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      pushToast({ title: "Profile deleted", variant: "success" });
    } catch (error) {
      logger.error("Error deleting profile", { error });
      pushToast({ title: "Delete failed", variant: "error" });
    } finally {
      setDeleting(false);
    }
  };

  const toolbar = (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
      <ProfileSwitcher
        profiles={profiles}
        value={profileId}
        onChange={onSelect}
        onNewProfile={onNewProfile}
      />
      <DefaultTemplatePanel look={look} />

      {saveState === "error" ? (
        <Button variant="ghost" size="sm" onClick={() => void flush()}>
          Couldn&apos;t save. Retry
        </Button>
      ) : (
        <span role="status" className="text-agent-on-surface-variant text-xs">
          {saveState === "saved" ? "Saved" : "Saving…"}
        </span>
      )}

      <div className="ml-auto flex items-center gap-2">
        <UndoRedoButtons />
        <ProfileActionButtons
          onNewProfile={onNewProfile}
          onDeleteProfile={() => setConfirmDelete(true)}
          canDelete={!deleting && profiles.length > 1}
          onImportResume={() => setShowImportModal(true)}
          onImportJSON={() => setShowImportJsonModal(true)}
          onExportJSON={() => exportAs("json")}
          onExportTXT={() => exportAs("txt")}
        />
      </div>
    </div>
  );

  return (
    <div className="text-agent-on-surface flex flex-col gap-4 xl:h-full">
      <ProfileCanvasProvider
        key={seed.n}
        resume={seed.resume}
        onChange={handleChange}
        customization={look}
      >
        {/* Toolbar lives in the app header (AppShell's slot); inline until it mounts. */}
        {headerSlot ? createPortal(toolbar, headerSlot) : toolbar}

        <BaseProfileIntro />

        <div className="flex flex-col gap-4 xl:min-h-0 xl:flex-1 xl:flex-row">
          {/* Bounded height: the canvas fits its zoom to this box. */}
          <div className="bg-agent-surface-low flex h-[80vh] min-h-[600px] min-w-0 flex-1 flex-col overflow-hidden rounded-xl xl:h-auto xl:min-h-0">
            <DocumentCanvas />
          </div>

          {/* Beside the canvas: as tall as its content, capped at the canvas
              height with its own scroll, so it stays in view. */}
          <aside className="bg-agent-surface-low flex shrink-0 flex-col overflow-hidden rounded-xl xl:max-h-full xl:w-80 xl:self-start">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              <section className="space-y-3">
                <h3 className="text-agent-on-surface-variant text-xs font-semibold tracking-wide uppercase">
                  Resume preferences
                </h3>
                <ResumeRulesPanel profileId={profileId} />
              </section>
              {/* Inside the provider: Apply goes through the canvas's own edit path. */}
              <section className="border-agent-outline-variant space-y-3 border-t pt-4">
                <h3 className="text-agent-on-surface-variant text-xs font-semibold tracking-wide uppercase">
                  Profile check
                </h3>
                <ProfileAuditPanel profileId={profileId} bare />
              </section>
            </div>
          </aside>
        </div>
      </ProfileCanvasProvider>

      <UnsavedChangesGuard isDirty={saveState !== "saved"} />

      <ConfirmDialog
        isOpen={confirmDelete}
        title="Delete this profile?"
        message="This can't be undone."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />

      <ImportResumeModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImport={handleImport}
      />

      <ImportJsonModal
        isOpen={showImportJsonModal}
        onClose={() => setShowImportJsonModal(false)}
        onImport={handleImport}
      />
    </div>
  );
}

export default function ProfilePage() {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const { selectedProfileId, setSelectedProfileId } = useProfileSelection();

  const { data: profiles = [], isLoading: profilesLoading } = useQuery({
    queryKey: ["profiles"],
    queryFn: getAllProfiles,
  });

  // Select the first profile when none (or a deleted one) is selected.
  useEffect(() => {
    if (
      profiles.length > 0 &&
      !profiles.some((p) => p.id === selectedProfileId)
    ) {
      setSelectedProfileId(profiles[0].id);
    }
  }, [profiles, selectedProfileId, setSelectedProfileId]);

  const { data } = useProfileQuery(selectedProfileId);

  // The user's default look; the built-in default if it can't be read.
  const { data: look, isPending: lookPending } = useQuery({
    queryKey: ["defaultCustomization"],
    queryFn: getDefaultCustomization,
  });

  const createModal = (
    <CreateProfileModal
      isOpen={showCreateModal}
      onClose={() => setShowCreateModal(false)}
      onCreated={setSelectedProfileId}
    />
  );

  if (!profilesLoading && profiles.length === 0) {
    return (
      <>
        <FallbackState
          iconName="user"
          title="No profile yet"
          description="Create a profile, then fill it in on the page."
          action={
            <Button onClick={() => setShowCreateModal(true)}>
              Create profile
            </Button>
          }
        />
        {createModal}
      </>
    );
  }

  if (selectedProfileId === null || !data || lookPending) {
    return (
      <FallbackState
        iconName="loader"
        title="Loading profile..."
        description="Please wait while we load your profile data."
      />
    );
  }

  return (
    <>
      <ProfileEditor
        key={selectedProfileId}
        profileId={selectedProfileId}
        initial={data}
        look={look ?? DEFAULT_CUSTOMIZATION}
        profiles={profiles}
        onSelect={setSelectedProfileId}
        onNewProfile={() => setShowCreateModal(true)}
      />
      {createModal}
    </>
  );
}
