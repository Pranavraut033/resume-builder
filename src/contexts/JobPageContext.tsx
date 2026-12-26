"use client";

import { Customization } from "@prisma/client";
import {
  RefetchOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { deepClone } from "fast-json-patch";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
  useMemo,
  useEffect,
  useRef,
} from "react";

import { JobData } from "@/actions/job";
import {
  updateCoverLetter as updateCoverLetterAction,
  updateResume as updateResumeAction,
  updateOrCreateCustomization as updateCustomizationAction,
  saveAtsAnalysis as saveAtsAnalysisAction,
  saveFitCheck as saveFitCheckAction,
} from "@/actions/job";
import { PdfPreviewModal } from "@/components/job-v2/PdfPreviewModal";
import { Button } from "@/components/ui/Button";
import { FallbackState } from "@/components/ui/FallbackState";
import { useToast } from "@/components/ui/ToastProvider";
import { JobPageData, useJobPageDataQuery } from "@/hooks/useJobPageDataQuery";
import { areJsonValuesEqual } from "@/lib";
import { DateFormat } from "@/lib/date";
import { exportFilename } from "@/lib/exportFilename";
import { loadGoogleFont } from "@/lib/fontLoader";
import { ResumeHistory } from "@/lib/llm/ResumeHistory";
import logger from "@/lib/logger";
import {
  buildCoverLetterPdfBlob,
  buildResumePdfBlob,
  generateCoverLetterPDF,
  generateResumePDF,
} from "@/lib/pdfExport";
import { coverLetterToText, resumeToText } from "@/lib/resumeToText";
import {
  DEFAULT_CUSTOMIZATION,
  SanitizedCustomization,
} from "@/types/customization";
import { DocumentAnalysisJSON } from "@/types/documentAnalysis";
import { FitCheckJSON } from "@/types/fitCheck";
import { ResumeJSON } from "@/types/resume";

import {
  ResumeEditorContext,
  ResumeEditorContextType,
} from "./ResumeEditorContext";

export type EditorContentType = "resume" | "coverLetter";
type SanitizedFields = "id" | "createdAt" | "updatedAt";

export type Sanitize<T> = Omit<T, SanitizedFields>;
type SaveToDbArgs =
  | [
      contentType: "resume",
      data: ResumeJSON,
      customization: SanitizedCustomization,
    ]
  | [
      contentType: "coverLetter",
      data: string,
      customization: SanitizedCustomization,
    ]
  // Named "ats" for historical reasons — the underlying data is a
  // DocumentAnalysisJSON (Deep Analysis), see saveAtsAnalysis's own doc
  // comment in src/lib/db/job.ts.
  | [contentType: "ats", data: DocumentAnalysisJSON]
  | [contentType: "fitCheck", data: FitCheckJSON];

export interface JobPageContextType {
  contentType: EditorContentType;
  coverLetter: string;
  customization: SanitizedCustomization;
  job: JobData;
  profile: ResumeJSON;
  historyRef: React.RefObject<ResumeHistory | null>;
  resume: ResumeJSON;
  atsAnalysis: DocumentAnalysisJSON | null;
  setAtsAnalysis: (analysis: DocumentAnalysisJSON) => void;
  fitCheck: FitCheckJSON | null;
  setFitCheck: (fitCheck: FitCheckJSON) => void;
  updateCoverLetterState: (text: string) => void;
  updateCustomizationState: (updates: Partial<Sanitize<Customization>>) => void;
  updateResumeState: (
    updates: Partial<Sanitize<ResumeJSON>>,
    note?: string
  ) => void;
  undoResume: () => void;
  redoResume: () => void;
  refetch: (options?: RefetchOptions, ...fields: (keyof JobPageData)[]) => void;
  isExportingPdf: boolean;
  isExportingTxt: boolean;
  onPDFExport: () => void;
  onPDFPreview: () => void;
  onTXTExport: () => void;
  onJSONExport: () => void;
  onCopyText: () => void;
  saveToDb: (...args: SaveToDbArgs) => void;
  saveStatus: "idle" | "saving" | "saved" | "error";
  customizationSaveState: "saved" | "saving" | "error";
  isDirtyCoverLetter: boolean;
  isDirtyResume: boolean;
  setContentType: (type: EditorContentType) => void;
}

const JobPageContext = createContext<JobPageContextType | null>(null);

interface JobPageProviderProps {
  children: ReactNode;
  serverData: JobPageData;
  jobId: number;
}
export function JobPageProvider({
  children,
  serverData,
  jobId,
}: JobPageProviderProps) {
  const { data, isLoading, isError, refetch } = useJobPageDataQuery(
    jobId,
    serverData
  );
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const queryContentType = params.get("contentType");
  const router = useRouter();
  const pathname = usePathname();

  const [contentType, setContentType] = useState<EditorContentType>(
    queryContentType === "coverLetter" ? "coverLetter" : "resume"
  );

  // Latest (possibly autosaved-but-not-yet-refetched) look per document.
  const looksRef = useRef<
    Partial<Record<EditorContentType, SanitizedCustomization>>
  >({});

  const handleSetContentType = useCallback(
    (type: EditorContentType) => {
      setContentType(type);
      // Each document (resume / cover letter) has its own customization row.
      // Re-seed on every switch, or the panel keeps showing (and saving)
      // whichever document's customization happened to be loaded last.
      setCustomization(
        looksRef.current[type] ??
          (type === "coverLetter" ? data?.coverLetter : data?.resume)
            ?.customizations ??
          DEFAULT_CUSTOMIZATION
      );
      const newUrl =
        type === "coverLetter"
          ? `${pathname}?contentType=coverLetter`
          : pathname;
      router.replace(newUrl, { scroll: false });
    },
    [pathname, router, data?.coverLetter, data?.resume]
  );

  const [isExportingTxt, setIsExportingTxt] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | undefined>();
  const [previewFilename, setPreviewFilename] = useState("");

  const resumeInitial = data?.resume?.contentJson ?? data!.profile;

  const [resume, setResumeState] = useState<ResumeJSON>(
    resumeInitial ? deepClone(resumeInitial) : ({} as ResumeJSON)
  );
  const historyRef = useRef<ResumeHistory>(new ResumeHistory(resumeInitial));
  // Last DB content this local state was known to match — lets the sync
  // effects below tell "the query cache moved because someone else wrote to
  // the DB (e.g. MCP)" apart from "the query cache moved because our own
  // save just landed", without clobbering genuinely unsaved local edits.
  const lastSyncedResumeRef = useRef<ResumeJSON>(resumeInitial);

  const [coverLetter, updateCoverLetterState] = useState<string>(
    data?.coverLetter?.contentText || ""
  );
  const lastSyncedCoverLetterRef = useRef<string>(
    data?.coverLetter?.contentText || ""
  );

  const [customization, setCustomization] = useState<SanitizedCustomization>(
    (contentType === "coverLetter" && data?.coverLetter
      ? data.coverLetter?.customizations
      : data?.resume && data.resume?.customizations) ?? DEFAULT_CUSTOMIZATION
  );

  const [atsAnalysis, setAtsAnalysis] = useState<DocumentAnalysisJSON | null>(
    data?.resume?.atsAnalysis ?? data?.job?.baseProfileAnalysis ?? null
  );

  const [fitCheck, setFitCheck] = useState<FitCheckJSON | null>(
    data?.resume?.fitCheck ?? null
  );

  const { pushToast } = useToast();

  // Autosave the look: customization row only (never updateResume, which
  // snapshots version history), 600 ms after the last edit, and only for rows
  // that already have an id (no id would create an orphan row).
  const savedLooksRef = useRef<
    Partial<Record<EditorContentType, SanitizedCustomization>>
  >({});
  const pendingLookRef = useRef<{
    type: EditorContentType;
    values: SanitizedCustomization;
  } | null>(null);
  const lookTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lookInFlightRef = useRef(0);
  const lookErrorToastedRef = useRef(false);
  const [customizationSaveState, setCustomizationSaveState] = useState<
    "saved" | "saving" | "error"
  >("saved");

  const flushCustomization = useCallback(async () => {
    clearTimeout(lookTimerRef.current);
    const pending = pendingLookRef.current;
    pendingLookRef.current = null;
    if (!pending?.values.id) return;

    const previous = savedLooksRef.current[pending.type];
    savedLooksRef.current[pending.type] = pending.values;
    lookInFlightRef.current++;
    setCustomizationSaveState("saving");
    try {
      await updateCustomizationAction(pending.values);
      lookErrorToastedRef.current = false;
      if (--lookInFlightRef.current === 0) setCustomizationSaveState("saved");
      // Keep the page's stored copy current, or the adopt effect below would
      // take the old look for a change made elsewhere.
      queryClient.setQueryData(
        [pending.type, jobId],
        (old: JobPageData[EditorContentType] | undefined) =>
          old ? { ...old, customizations: pending.values } : old
      );
    } catch (err) {
      lookInFlightRef.current--;
      // Not saved: forget that we called it saved and keep it queued, so the
      // next change, document switch or unmount tries again.
      savedLooksRef.current[pending.type] = previous;
      pendingLookRef.current ??= pending;
      setCustomizationSaveState("error");
      logger.error("JobPageContext", "Failed to save customization:", err);
      if (!lookErrorToastedRef.current) {
        lookErrorToastedRef.current = true;
        pushToast({
          title: "Couldn't save your look changes",
          description: err instanceof Error ? err.message : undefined,
          variant: "error",
        });
      }
    }
  }, [jobId, pushToast, queryClient]);

  useEffect(() => {
    looksRef.current[contentType] = customization;
    const saved = savedLooksRef.current[contentType];
    if (!saved) {
      savedLooksRef.current[contentType] = customization; // baseline
      return;
    }
    if (!customization.id) return;
    if (areJsonValuesEqual(customization, saved)) {
      // Changed and changed back before the save: drop the queued save.
      if (pendingLookRef.current?.type === contentType) {
        clearTimeout(lookTimerRef.current);
        pendingLookRef.current = null;
      }
      return;
    }
    pendingLookRef.current = { type: contentType, values: customization };
    clearTimeout(lookTimerRef.current);
    lookTimerRef.current = setTimeout(flushCustomization, 600);
  }, [customization, contentType, flushCustomization]);

  // Adopt a look that changed outside this page (an assistant, another
  // window), or the next style edit here would save the old look over it.
  // Declared after the autosave effect, which queues a local edit first.
  useEffect(() => {
    if (pendingLookRef.current || lookInFlightRef.current > 0) return;
    for (const type of ["resume", "coverLetter"] as const) {
      const incoming = data?.[type]?.customizations;
      const saved = savedLooksRef.current[type];
      if (!incoming) continue;
      // Every save bumps updatedAt, so our own save would look like a change
      // and remount the cover letter editor under the user's caret.
      if (
        saved &&
        areJsonValuesEqual(
          { ...incoming, updatedAt: null },
          { ...saved, updatedAt: null }
        )
      )
        continue;
      savedLooksRef.current[type] = incoming;
      looksRef.current[type] = incoming;
      if (type === contentType) setCustomization(incoming);
    }
  }, [data, contentType]);

  // Flush a pending save when switching resume/cover letter and on unmount.
  useEffect(
    () => () => {
      void flushCustomization();
    },
    [contentType, flushCustomization]
  );

  const updateResumeState = useCallback(
    (updates: Partial<Sanitize<ResumeJSON>>, note?: string) => {
      setResumeState((prev) => {
        const updated = { ...prev, ...updates };

        // Deferred: addEntry synchronously notifies history-change listeners
        // (e.g. InlineJobPageLayout's setHistoryState), which must not run
        // while this updater is still executing inside React's render phase.
        queueMicrotask(() => {
          historyRef.current.addEntry(updated, note ?? "Resume updated");
        });

        return updated;
      });
    },
    []
  );

  const updateCustomizationState = useCallback(
    (updates: Partial<SanitizedCustomization>) =>
      setCustomization((prev) => ({ ...prev, ...updates })),
    []
  );

  // Undo/redo apply the reverted/replayed document back to React state
  // without recording a new history entry.
  const undoResume = useCallback(() => {
    const result = historyRef.current.undo();
    if (result) setResumeState(result);
  }, []);

  const redoResume = useCallback(() => {
    const result = historyRef.current.redo();
    if (result) setResumeState(result);
  }, []);

  const onPDFPreview = useCallback(async () => {
    const jobData = data?.job;
    if (!jobData) return;

    const isCoverLetter = contentType === "coverLetter";
    setPreviewFilename(
      exportFilename(
        resume.header.name,
        jobData.company?.name,
        isCoverLetter ? "cover-letter" : "resume"
      )
    );
    setPreviewBlob(null);
    setPreviewError(undefined);
    setPreviewLoading(true);
    setIsPreviewOpen(true);
    setIsExportingPdf(true);

    try {
      setPreviewBlob(
        isCoverLetter
          ? await buildCoverLetterPdfBlob(
              coverLetter,
              resume,
              customization,
              jobData.details
            )
          : await buildResumePdfBlob(resume, customization)
      );
    } catch (err) {
      logger.error("JobPageContext", "PDF preview failed:", err);
      setPreviewError("Could not generate the PDF preview.");
    } finally {
      setPreviewLoading(false);
      setIsExportingPdf(false);
    }
  }, [data?.job, contentType, resume, customization, coverLetter]);

  const onPDFExport = useCallback(async () => {
    const jobData = data?.job;
    if (!jobData) return;

    setIsExportingPdf(true);

    try {
      if (contentType === "coverLetter") {
        const filename = exportFilename(
          resume.header.name,
          jobData.company?.name,
          "cover-letter"
        );
        await generateCoverLetterPDF(
          coverLetter,
          resume,
          customization,
          filename,
          jobData.details
        );
      } else {
        const filename = exportFilename(
          resume.header.name,
          jobData.company?.name,
          "resume"
        );
        await generateResumePDF(resume, customization, filename);
      }
    } catch (err) {
      logger.error("JobPageContext", "PDF export failed:", err);
      pushToast({ title: "PDF export failed", variant: "error" });
    } finally {
      setIsExportingPdf(false);
    }
  }, [data?.job, contentType, pushToast, resume, customization, coverLetter]);

  const generateContentText = useCallback(() => {
    if (contentType === "coverLetter") {
      return coverLetterToText(
        coverLetter,
        resume,
        data?.job?.details,
        customization.dateFormat as DateFormat
      );
    } else {
      return resumeToText(resume);
    }
  }, [
    contentType,
    coverLetter,
    resume,
    data?.job?.details,
    customization.dateFormat,
  ]);

  const onTXTExport = () => {
    if (!job)
      return pushToast({
        title: "No job context",
        description: "Cannot export without job context.",
        variant: "error",
      });

    setIsExportingTxt(true);
    const textContent = generateContentText();
    const blob = new Blob([textContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      contentType === "coverLetter"
        ? `${job.company?.name} Cover Letter.txt`
        : `${job.company?.name} ${resume.header.name}-Resume.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setTimeout(() => {
      setIsExportingTxt(false);
    }, 2000);
  };

  const onJSONExport = useCallback(() => {
    const jobData = data?.job;
    if (!jobData)
      return pushToast({
        title: "No job context",
        description: "Cannot export without job context.",
        variant: "error",
      });

    const payload =
      contentType === "coverLetter"
        ? JSON.stringify({ coverLetter }, null, 2)
        : JSON.stringify(resume, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      contentType === "coverLetter"
        ? `${jobData.company?.name} Cover Letter.json`
        : `${jobData.company?.name} ${resume.header.name}-Resume.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [contentType, coverLetter, data?.job, pushToast, resume]);

  const onCopyText = useCallback(() => {
    navigator.clipboard.writeText(generateContentText());

    pushToast({
      title: "Content copied to clipboard",
      variant: "success",
    });
  }, [generateContentText, pushToast]);

  const { mutate: saveCoverLetter, status: coverLetterStatus } = useMutation({
    mutationFn: (data: {
      coverLetter: string;
      customization: SanitizedCustomization;
    }) => updateCoverLetterAction(jobId, data.coverLetter, data.customization),
    onSuccess: () => {
      refetch(undefined, "coverLetter");
      pushToast({ title: "Cover letter saved", variant: "success" });
    },
    onError: (err) => {
      const errorMsg =
        err instanceof Error ? err.message : "Failed to save cover letter";
      console.error("Failed to save cover letter:", err);
      pushToast({
        title: "Save failed",
        description: errorMsg,
        variant: "error",
      });
    },
  });

  const { mutate: saveResume, status: resumeStatus } = useMutation({
    mutationFn: (data: {
      resume: ResumeJSON;
      customization: SanitizedCustomization;
    }) => updateResumeAction(jobId, data.resume, data.customization),
    onSuccess: () => {
      refetch(undefined, "resume");
      pushToast({ title: "Resume saved", variant: "success" });
    },
    onError: (err) => {
      const errorMsg =
        err instanceof Error ? err.message : "Failed to save resume";
      console.error("Failed to save resume:", err);
      pushToast({
        title: "Save failed",
        description: errorMsg,
        variant: "error",
      });
    },
  });

  const saveAtsAnalysisMutation = useMutation({
    mutationFn: (data: { atsAnalysis: DocumentAnalysisJSON }) =>
      saveAtsAnalysisAction(jobId, data.atsAnalysis),
    onSuccess: () => {
      refetch(undefined, "resume");
      logger.info("JobPageContext", "Deep Analysis saved successfully");
    },
    onError: (err) => {
      const errorMsg =
        err instanceof Error ? err.message : "Failed to save Deep Analysis";
      logger.error("JobPageContext", "Failed to save Deep Analysis:", err);
      pushToast({
        title: "Save failed",
        description: errorMsg,
        variant: "error",
      });
    },
  });

  const saveFitCheckMutation = useMutation({
    mutationFn: (data: { fitCheck: FitCheckJSON }) =>
      saveFitCheckAction(jobId, data.fitCheck),
    onSuccess: () => {
      refetch(undefined, "resume");
      logger.info("JobPageContext", "Fit Check saved successfully");
    },
    onError: (err) => {
      const errorMsg =
        err instanceof Error ? err.message : "Failed to save Fit Check";
      logger.error("JobPageContext", "Failed to save Fit Check:", err);
      pushToast({
        title: "Save failed",
        description: errorMsg,
        variant: "error",
      });
    },
  });

  const saveToDb = useCallback(
    (...args: SaveToDbArgs) => {
      const [contentType, data, customization] = args;
      if (contentType === "coverLetter")
        saveCoverLetter({ coverLetter: data, customization });
      else if (contentType === "resume")
        saveResume({ resume: data, customization });
      else if (contentType === "ats")
        saveAtsAnalysisMutation.mutate({ atsAnalysis: data });
      else if (contentType === "fitCheck")
        saveFitCheckMutation.mutate({ fitCheck: data });
    },
    [saveCoverLetter, saveResume, saveAtsAnalysisMutation, saveFitCheckMutation]
  );

  useEffect(() => {
    if (customization.fontFamily) {
      // full: true — the applied resume font needs every weight it ships
      // (bold headings etc.), not just the single preview weight.
      loadGoogleFont(customization.fontFamily, { full: true });
    }
  }, [customization.fontFamily]);

  // Adopt DB content that changed outside this tab (e.g. an MCP-driven edit)
  // once the query refetches (TanStack's default refetchOnWindowFocus is
  // what actually triggers that refetch). Skipped when local state has
  // unsaved edits of its own, so an in-progress edit here never gets
  // silently overwritten by an external write.
  useEffect(() => {
    const incoming = data?.resume?.contentJson;
    if (!incoming || areJsonValuesEqual(incoming, lastSyncedResumeRef.current))
      return;

    // Outside the updater, which React's StrictMode runs twice.
    const lastSynced = lastSyncedResumeRef.current;
    lastSyncedResumeRef.current = incoming;
    setResumeState((prev) => {
      const hasLocalEdits = !areJsonValuesEqual(prev, lastSynced);
      if (hasLocalEdits) return prev;
      // In the history too, or the next Undo would step from the old text and
      // drop this change. Deferred for the reason given in updateResumeState.
      queueMicrotask(() => {
        historyRef.current.addEntry(incoming, "Changed outside this page");
      });
      return deepClone(incoming);
    });
  }, [data?.resume?.contentJson]);

  // The analysis has no local edits to protect: adopt whatever a refetch
  // brings, so one saved by an assistant is seen (and never overwritten by
  // the check without AI, which looks at this state).
  useEffect(() => {
    const incoming = data?.resume?.atsAnalysis;
    if (incoming) setAtsAnalysis(incoming);
  }, [data?.resume?.atsAnalysis]);

  useEffect(() => {
    const incoming = data?.coverLetter?.contentText;
    if (incoming === undefined || incoming === lastSyncedCoverLetterRef.current)
      return;

    const lastSynced = lastSyncedCoverLetterRef.current;
    lastSyncedCoverLetterRef.current = incoming;
    updateCoverLetterState((prev) => (prev === lastSynced ? incoming : prev));
  }, [data?.coverLetter?.contentText]);

  const isDirtyCoverLetter = useMemo(() => {
    // `?? ""`: a job with no cover letter yet must not read as permanently dirty.
    return (data?.coverLetter?.contentText ?? "") !== coverLetter;
  }, [coverLetter, data?.coverLetter]);

  const isDirtyResume = useMemo(() => {
    if (!data?.resume?.contentJson) return false;
    return !areJsonValuesEqual(data?.resume?.contentJson, resume);
  }, [resume, data?.resume]);

  if (isLoading) {
    return (
      <FallbackState
        iconName="loader"
        title="Loading editor context"
        description="Fetching your resume and cover letter data. This should only take a moment."
        action={null}
      />
    );
  }

  if (!data || isError) {
    return (
      <FallbackState
        title="Editor context unavailable"
        description="We couldn’t load your editor data right now. Refresh the app or try again later."
        action={
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Reload
          </Button>
        }
      />
    );
  }

  const job = data.job;
  const saveStatus =
    coverLetterStatus === "pending" ||
    resumeStatus === "pending" ||
    saveAtsAnalysisMutation.status === "pending" ||
    saveFitCheckMutation.status === "pending"
      ? "saving"
      : coverLetterStatus === "error" ||
          resumeStatus === "error" ||
          saveAtsAnalysisMutation.status === "error" ||
          saveFitCheckMutation.status === "error"
        ? "error"
        : coverLetterStatus === "success" ||
            resumeStatus === "success" ||
            saveAtsAnalysisMutation.status === "success" ||
            saveFitCheckMutation.status === "success"
          ? "saved"
          : "idle";

  const value: JobPageContextType = {
    atsAnalysis,
    contentType,
    coverLetter,
    customization,
    customizationSaveState,
    fitCheck,
    historyRef,
    isDirtyCoverLetter,
    isDirtyResume,
    isExportingPdf,
    isExportingTxt,
    job,
    onCopyText,
    onJSONExport,
    onPDFExport,
    onPDFPreview,
    onTXTExport,
    profile: data.profile,
    refetch,
    resume,
    saveStatus,
    saveToDb,
    setAtsAnalysis,
    setFitCheck,
    setContentType: handleSetContentType,
    updateCoverLetterState,
    updateCustomizationState,
    updateResumeState,
    undoResume,
    redoResume,
  };

  const editorValue: ResumeEditorContextType = {
    contentType,
    customization,
    historyRef,
    redoResume,
    resume,
    undoResume,
    updateCustomizationState,
    updateResumeState,
  };

  return (
    <JobPageContext.Provider value={value}>
      <ResumeEditorContext.Provider value={editorValue}>
        {children}
      </ResumeEditorContext.Provider>
      <PdfPreviewModal
        open={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        blob={previewBlob}
        loading={previewLoading}
        error={previewError}
        filename={previewFilename}
      />
    </JobPageContext.Provider>
  );
}

export function useJobPageContext() {
  const context = useContext(JobPageContext);

  if (!context) {
    throw new Error("useJobPageContext must be used within JobPageProvider");
  }
  return context;
}

/** Null outside a job page (e.g. the profile canvas). */
export function useJobPageContextOptional() {
  return useContext(JobPageContext);
}
