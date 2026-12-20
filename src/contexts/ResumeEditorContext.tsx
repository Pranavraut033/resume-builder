"use client";

import { Customization } from "@prisma/client";
import { createContext, useContext } from "react";

import { ResumeHistory } from "@/lib/llm/ResumeHistory";
import { SanitizedCustomization } from "@/types/customization";
import { ResumeJSON } from "@/types/resume";

import { EditorContentType, Sanitize } from "./JobPageContext";

/**
 * The slice of editor state the document canvas, the template engine, the
 * inline fields and the section outline need to render and edit ONE resume.
 * Provided by `JobPageProvider` (a job's tailored resume) and by
 * `ProfileCanvasProvider` (the base profile). Job-only state (job, cover
 * letter, analysis, exports) stays in `JobPageContext`.
 */
export interface ResumeEditorContextType {
  resume: ResumeJSON;
  customization: SanitizedCustomization;
  contentType: EditorContentType;
  historyRef: React.RefObject<ResumeHistory | null>;
  updateResumeState: (
    updates: Partial<Sanitize<ResumeJSON>>,
    note?: string
  ) => void;
  updateCustomizationState: (updates: Partial<Sanitize<Customization>>) => void;
  undoResume: () => void;
  redoResume: () => void;
}

export const ResumeEditorContext =
  createContext<ResumeEditorContextType | null>(null);

export function useResumeEditor() {
  const context = useContext(ResumeEditorContext);

  if (!context) {
    throw new Error(
      "useResumeEditor must be used within JobPageProvider or ProfileCanvasProvider"
    );
  }
  return context;
}
