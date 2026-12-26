"use client";

import { useEffect, useRef, useState } from "react";

import { CoverLetterRenderer } from "@/components/job/templates/coverLetter/CoverLetterRenderer";
import { TemplateRenderer } from "@/components/job/templates/TemplateRenderer";
import { Icon } from "@/components/ui/Icon";
import { useJobPageContextOptional } from "@/contexts/JobPageContext";
import { useResumeEditor } from "@/contexts/ResumeEditorContext";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import useResolveCustomization from "@/hooks/useResolveCustomization";
import cn from "@/lib/cn";
import { getPageDimensions } from "@/lib/pageDimensions";

import { InlineEditProvider } from "./resume/InlineEditContext";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;
const CANVAS_PADDING_X = 48; // matches px-6 on each side
const CANVAS_PADDING_Y = 160; // matches py-20 (80px top + 80px bottom)
const CANVAS_PADDING_Y_NO_BAR = 104; // matches pt-6 pb-20 (24px + 80px)

function clampZoom(z: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

/**
 * DocumentCanvas — the central WYSIWYG editing surface for the V2 inline editor.
 *
 * For the resume it renders the full TemplateRenderer as-is — section reorder/
 * hide/custom-section management lives in the SectionOutlinePanel drawer (see
 * InlineJobPageLayout), not as an overlay here. For cover letter it renders
 * CoverLetterRenderer with a click-to-edit overlay.
 */
export function DocumentCanvas() {
  const { resume, customization, contentType, updateResumeState } =
    useResumeEditor();
  // Job-only: cover letter + job details. Null on the profile page, where
  // there is only the resume.
  const jobPage = useJobPageContextOptional();
  // Only the job page floats a toolbar over the top of the canvas.
  const paddingY = jobPage ? CANVAS_PADDING_Y : CANVAS_PADDING_Y_NO_BAR;

  const { textSize, fontFamily, textColor } =
    useResolveCustomization(customization);

  const [isCoverLetterEditing, setIsCoverLetterEditing] = useState(false);
  const clContainerRef = useRef<HTMLDivElement>(null);

  useEscapeKey(isCoverLetterEditing, () => setIsCoverLetterEditing(false));

  // ── Zoom (resume canvas only) ────────────────────────────────────────────
  const { widthPx, heightPx } = getPageDimensions(
    customization.pageFormat,
    customization.marginSize
  );
  // State, not a ref: the effect must re-run when the element mounts late
  // (the profile page renders the canvas only after its data loads).
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const docRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [fitScale, setFitScale] = useState(1);
  const [docHeight, setDocHeight] = useState(0);

  useEffect(() => {
    if (contentType !== "resume" || !scrollEl) return;
    const el = scrollEl;
    const observer = new ResizeObserver(() => {
      setFitScale(
        clampZoom(
          Math.min(
            (el.clientWidth - CANVAS_PADDING_X) / widthPx,
            (el.clientHeight - paddingY) / heightPx
          )
        )
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [contentType, widthPx, heightPx, paddingY, scrollEl]);

  useEffect(() => {
    if (contentType !== "resume" || !docRef.current) return;
    const el = docRef.current;
    const observer = new ResizeObserver(() => setDocHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [contentType]);

  const effectiveScale = zoom === "fit" ? fitScale : zoom;

  if (contentType === "coverLetter" && jobPage) {
    const { coverLetter, job, updateCoverLetterState } = jobPage;
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-20">
        {/* Cover letter document canvas */}
        <div
          ref={clContainerRef}
          className={cn(
            "shadow-agent-modal relative mx-auto w-full cursor-text",
            "rounded-sm bg-white ring-1 ring-black/5",
            // Same page size as the resume canvas (getPageDimensions: A4
            // 794x1123, Letter 816x1056). Static class strings — a dynamic
            // value would need an inline style (hard rule 4).
            customization.pageFormat === "letter"
              ? "min-h-[1056px] max-w-[816px]"
              : "min-h-[1123px] max-w-[794px]"
          )}
          onClick={() => setIsCoverLetterEditing(true)}
          onBlur={() => {
            // Toolbar buttons preventDefault on mousedown, so focus only
            // leaves the container on a genuine click/tab away from it.
            setTimeout(() => {
              if (!clContainerRef.current?.contains(document.activeElement)) {
                setIsCoverLetterEditing(false);
              }
            }, 0);
          }}
        >
          <CoverLetterRenderer
            coverLetter={coverLetter}
            resume={resume}
            customization={customization}
            jobDetails={job.details}
            editable={isCoverLetterEditing}
            onChange={updateCoverLetterState}
          />
        </div>
        {/* Bottom spacer */}
        <div className="h-16" />
      </div>
    );
  }

  // ── Resume WYSIWYG canvas ──────────────────────────────────────────────────

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        ref={setScrollEl}
        className={cn(
          "flex min-h-0 flex-1 flex-col overflow-auto px-6 pb-20 [scrollbar-gutter:stable]",
          jobPage ? "pt-20" : "pt-6"
        )}
      >
        {/* Placeholder sized to the scaled document so scrollbars stay accurate
            and the unscaled content (laid out at its natural width) can be
            centered via margin auto. */}
        <div
          style={{
            width: widthPx * effectiveScale,
            height: docHeight * effectiveScale || undefined,
            margin: "0 auto",
          }}
        >
          <div
            ref={docRef}
            style={{
              width: widthPx,
              transform: `scale(${effectiveScale})`,
              transformOrigin: "top left",
            }}
          >
            {/* The TemplateRenderer is the single source of truth — it IS the document.
                InlineEditProvider makes every wired field click-to-edit. */}
            <div className="shadow-agent-modal rounded-sm bg-white ring-1 ring-black/5">
              <InlineEditProvider
                resume={resume}
                updateResume={updateResumeState}
                // Empty list sections need an "Add …" affordance on the
                // profile (no job page behind it); job pages are unchanged.
                emptySectionPlaceholders={!jobPage}
              >
                <div
                  // Labels (titles, dates, meta) use the font's natural line height,
                  // as react-pdf does for a Text without `lineHeight`; prose
                  // sets the body leading explicitly in both engines.
                  className={cn(textSize, "leading-[normal]")}
                  style={{ fontFamily, color: textColor }}
                >
                  <TemplateRenderer
                    resume={resume}
                    customization={customization}
                  />
                </div>
              </InlineEditProvider>
            </div>
          </div>
        </div>

        {/* Bottom spacer so last section isn't flush against viewport edge */}
        <div className="h-16" />
      </div>

      {/* Zoom control pill */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-40 -translate-x-1/2">
        <div className="border-agent-outline-variant bg-agent-surface-lowest/80 shadow-agent-modal pointer-events-auto flex items-center gap-0.5 rounded-full border p-1 backdrop-blur-xs">
          <button
            onClick={() => setZoom(clampZoom(effectiveScale - ZOOM_STEP))}
            disabled={effectiveScale <= MIN_ZOOM}
            className="text-agent-on-surface-variant hover:bg-agent-surface-container hover:text-agent-on-surface flex h-7 w-7 items-center justify-center rounded-full transition-all disabled:opacity-30"
            title="Zoom out"
          >
            <Icon name="minus" className="h-3.5 w-3.5" />
          </button>
          <span className="text-agent-on-surface-variant w-11 text-center text-xs font-medium tabular-nums">
            {Math.round(effectiveScale * 100)}%
          </span>
          <button
            onClick={() => setZoom(clampZoom(effectiveScale + ZOOM_STEP))}
            disabled={effectiveScale >= MAX_ZOOM}
            className="text-agent-on-surface-variant hover:bg-agent-surface-container hover:text-agent-on-surface flex h-7 w-7 items-center justify-center rounded-full transition-all disabled:opacity-30"
            title="Zoom in"
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
          </button>

          <span className="bg-agent-outline-variant mx-0.5 h-5 w-px" />

          <button
            onClick={() => setZoom("fit")}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-medium transition-all",
              zoom === "fit"
                ? "bg-agent-primary text-agent-on-primary"
                : "text-agent-on-surface-variant hover:bg-agent-surface-container hover:text-agent-on-surface"
            )}
            title="Fit to window"
          >
            Fit
          </button>
          <button
            onClick={() => setZoom(1)}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-medium transition-all",
              zoom === 1
                ? "bg-agent-primary text-agent-on-primary"
                : "text-agent-on-surface-variant hover:bg-agent-surface-container hover:text-agent-on-surface"
            )}
            title="Actual size"
          >
            100%
          </button>
        </div>
      </div>
    </div>
  );
}
