"use client";

import { useEffect, useState } from "react";

import { updateJobReaderPersona } from "@/actions/job";
import {
  DeepAnalysisPanel,
  isAiAnalysis,
} from "@/components/job/DeepAnalysisPanel";
import { ModelSelector } from "@/components/ModelSelector";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useJobPageContext } from "@/contexts/JobPageContext";
import useFitCheck from "@/hooks/useFitCheck";
import { describeRenderedPdf, RenderedView } from "@/lib/pdf/renderedView";
import { buildResumePdfBlob } from "@/lib/pdfExport";
import { useModelStore } from "@/store/modelStore";
import { FitCheckJSON, FitCheckSchema } from "@/types/fitCheck";
import { READER_ROLES, ReaderPersona } from "@/types/readerPersona";

import { FitCheckResult } from "./FitCheckResult";
import { SideDrawer } from "./SideDrawer";

const ROLE_WORDS: Record<ReaderPersona["role"], string> = {
  agency_recruiter: "an agency recruiter",
  hr_screener: "an HR screener",
  hiring_manager: "the hiring manager",
  founder: "a founder",
  unknown: "someone we couldn't identify",
};

/** "an HR screener, formal German ad" — the persona in plain words. */
export function describePersona(persona: ReaderPersona): string {
  const language =
    persona.language === "de"
      ? " German"
      : persona.language === "en"
        ? " English"
        : "";
  return `${ROLE_WORDS[persona.role]}, ${persona.tone}${language} ad`;
}

const fieldClass =
  "border-agent-outline-variant bg-agent-surface text-agent-on-surface rounded-lg border px-2 py-1.5 text-sm";

// What the guess starts from when the posting gave none. `language` is left
// out: prompts state it as fact, and nobody knows it here.
const EMPTY_PERSONA: ReaderPersona = {
  role: "unknown",
  seniority: "",
  scansFor: [],
  putOffBy: [],
  tone: "neutral",
  evidence: [],
};

/**
 * Correct who reads the application: role, tone and what they scan for. Other
 * persona fields are kept as they were. Saving writes through the server
 * action and refreshes the job so the "Read as" line and the next review pick
 * it up.
 */
function ReaderEditor({ onDone }: { onDone: () => void }) {
  const { job, refetch } = useJobPageContext();
  const current = job.details?.readerPersona ?? EMPTY_PERSONA;
  const [role, setRole] = useState(current.role);
  const [tone, setTone] = useState(current.tone);
  const [scansFor, setScansFor] = useState(current.scansFor.join(", "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateJobReaderPersona(job.id, {
        ...current,
        role,
        tone,
        scansFor: scansFor
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 6),
      });
      await refetch(undefined, "job");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border-agent-outline-variant flex flex-col gap-3 rounded-xl border p-4">
      <h3 className="text-agent-on-surface text-sm font-semibold">Reader</h3>
      <label className="text-agent-on-surface-variant flex flex-col gap-1 text-xs">
        Role
        <select
          className={fieldClass}
          value={role}
          onChange={(e) => setRole(e.target.value as ReaderPersona["role"])}
        >
          {READER_ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_WORDS[r]}
            </option>
          ))}
        </select>
      </label>
      <label className="text-agent-on-surface-variant flex flex-col gap-1 text-xs">
        Tone
        <select
          className={fieldClass}
          value={tone}
          onChange={(e) => setTone(e.target.value as ReaderPersona["tone"])}
        >
          <option value="formal">formal</option>
          <option value="neutral">neutral</option>
          <option value="casual">casual</option>
        </select>
      </label>
      <label className="text-agent-on-surface-variant flex flex-col gap-1 text-xs">
        Scans for (comma-separated)
        <input
          className={fieldClass}
          value={scansFor}
          onChange={(e) => setScansFor(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="text-agent-error text-xs">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void save()} disabled={saving}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone} disabled={saving}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

const buttonClass =
  "border-agent-outline-variant text-agent-on-surface-variant hover:bg-agent-surface-container flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

interface ReviewDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Opens the job's Details modal, where the reader can be changed. */
  onChangeReader: () => void;
}

/**
 * ReviewDrawer — one review, two parts, still two checks underneath:
 * "First impression" (Fit Check: the reader's 30-second take on the PDF as
 * one paragraph, plus the fit level other pages filter by) and "Mistakes"
 * (Deep Analysis: a read-only proofreading list of typos, grammar, wording,
 * AI-sounding phrasing and layout issues). Suggestions only: nothing here
 * edits the resume. "Run review" runs fit first, then the document check;
 * each keeps its own loading and error state. Both read the PDF the reader
 * opens (see src/lib/pdf/renderedView.ts); if that can't be built, they run
 * without it.
 */
export function ReviewDrawer({
  open,
  onClose,
  onChangeReader,
}: ReviewDrawerProps) {
  const activeModelPair = useModelStore((s) => s.activeModelPair);
  const {
    resume,
    customization,
    job,
    fitCheck,
    setFitCheck,
    saveToDb,
    atsAnalysis,
  } = useJobPageContext();
  // Without a model an AI review can't be redone, so it is kept as it is.
  const keepsAiReview = !activeModelPair && isAiAnalysis(atsAnalysis);
  const [fitResult, setFitResult] = useState<FitCheckJSON | null>(null);
  // Each increase starts the document check (see DeepAnalysisPanel).
  const [documentRun, setDocumentRun] = useState(0);
  const [editingReader, setEditingReader] = useState(false);

  // Seed once from the persisted result so a reload doesn't reset the section.
  useEffect(() => {
    if (fitCheck && !fitResult) setFitResult(fitCheck);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitCheck]);

  const {
    mutate: analyzeFit,
    status: fitStatus,
    error: fitError,
  } = useFitCheck({
    onSuccess: (result) => {
      setFitResult(result.result);
      // Persisted so /documents can rank by fit level.
      saveToDb("fitCheck", result.result);
      setFitCheck(result.result);
    },
  });

  const getRendered = async (): Promise<RenderedView | null> => {
    try {
      const blob = await buildResumePdfBlob(resume, customization);
      return await describeRenderedPdf(
        new Uint8Array(await blob.arrayBuffer())
      );
    } catch {
      return null; // never blocks the review
    }
  };

  const runReview = async () => {
    // No AI: only the offline document check runs; the first impression
    // (and any earlier one) stays as it is.
    if (!activeModelPair) {
      setDocumentRun((n) => n + 1);
      return;
    }
    setFitResult(null);
    const rendered = await getRendered();
    analyzeFit(
      { resume, jobDetails: job?.details, rendered },
      {
        onSettled: () => {
          setDocumentRun((n) => n + 1);
        },
      }
    );
  };

  const fit =
    fitResult && FitCheckSchema.safeParse(fitResult).success ? fitResult : null;
  const fitStale = Boolean(fitResult) && !fit;
  const fitLoading = fitStatus === "pending";
  const persona = job?.details?.readerPersona;

  return (
    <SideDrawer open={open} onClose={onClose} icon="target" title="Review">
      <div className="flex-1 overflow-y-auto">
        <div className="flex flex-col gap-4 p-4 pb-2">
          <p className="text-agent-on-surface-variant text-xs">
            {persona && persona.role !== "unknown" ? (
              <>Read as: {describePersona(persona)}. </>
            ) : (
              <>Reader not identified from the posting. </>
            )}
            <button
              type="button"
              onClick={onChangeReader}
              className="text-agent-primary underline"
            >
              change
            </button>
            {" · "}
            <button
              type="button"
              onClick={() => setEditingReader((open) => !open)}
              className="text-agent-primary underline"
            >
              edit reader
            </button>
          </p>
          {editingReader && (
            <ReaderEditor onDone={() => setEditingReader(false)} />
          )}
          <ModelSelector
            needsAiLabel={
              keepsAiReview
                ? "Your AI review is kept. Running it again needs AI."
                : "The first impression needs AI."
            }
            askAssistant={`Review my resume for ${job?.details?.job?.job_title ?? "this job"} in Udaan`}
          />
          <button
            type="button"
            onClick={() => void runReview()}
            disabled={fitLoading || keepsAiReview}
            className={buttonClass}
          >
            <Icon name="target" className="h-4 w-4" />
            {activeModelPair ? "Run review" : "Check without AI"}
          </button>
        </div>

        <section className="flex flex-col gap-4 p-4">
          <h3 className="text-agent-on-surface text-sm font-semibold">
            First impression
          </h3>
          {fitLoading && (
            <div className="text-agent-on-surface-variant flex items-center gap-2 py-4 text-sm">
              <Icon name="spinner" className="h-4 w-4 animate-spin" />
              Analyzing…
            </div>
          )}
          {fitStatus === "error" && (
            <p role="alert" className="text-agent-error text-sm">
              {fitError?.message ?? "Fit check failed"}
            </p>
          )}
          {fitStale && (
            <p className="text-xs text-amber-700">
              This analysis predates the new format — re-run it.
            </p>
          )}
          {fit && <FitCheckResult result={fit} />}
          {!fit && !fitLoading && fitStatus !== "error" && !fitStale && (
            <p className="text-agent-on-surface-variant text-xs">
              How the reader would react in the first 30 seconds with your PDF.
            </p>
          )}
        </section>

        <section className="border-agent-outline-variant border-t">
          <h3 className="text-agent-on-surface px-4 pt-4 text-sm font-semibold">
            Mistakes
          </h3>
          <DeepAnalysisPanel
            getRendered={getRendered}
            runSignal={documentRun}
          />
        </section>
      </div>
    </SideDrawer>
  );
}
