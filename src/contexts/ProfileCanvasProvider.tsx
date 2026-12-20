"use client";

import { deepClone } from "fast-json-patch";
import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { loadGoogleFont } from "@/lib/fontLoader";
import { ResumeHistory } from "@/lib/llm/ResumeHistory";
import { SanitizedCustomization } from "@/types/customization";
import { ResumeJSON } from "@/types/resume";

import {
  ResumeEditorContext,
  ResumeEditorContextType,
} from "./ResumeEditorContext";

interface ProfileCanvasProviderProps {
  /** Initial profile. Later changes are ignored: remount with a new `key` to reseed. */
  resume: ResumeJSON;
  /** Called with the full merged resume after every edit, undo and redo. */
  onChange: (next: ResumeJSON) => void;
  /** The look to render with (the user's default). Not editable here. */
  customization: SanitizedCustomization;
  children: ReactNode;
}

/**
 * Provides `ResumeEditorContext` for the base profile, so `DocumentCanvas`
 * edits it exactly like a job's resume. State handling mirrors
 * `JobPageProvider` (partial merge + `ResumeHistory`); saving is the caller's
 * `onChange`.
 */
export function ProfileCanvasProvider({
  resume: initial,
  onChange,
  customization,
  children,
}: ProfileCanvasProviderProps) {
  const [resume, setResume] = useState<ResumeJSON>(() => deepClone(initial));
  // Latest resume, so two edits in one tick compose instead of overwriting.
  const latest = useRef(resume);
  const [historyRef] = useState<React.RefObject<ResumeHistory | null>>(() => ({
    current: new ResumeHistory(initial),
  }));

  const commit = useCallback(
    (next: ResumeJSON) => {
      latest.current = next;
      setResume(next);
      onChange(next);
    },
    [onChange]
  );

  const updateResumeState = useCallback(
    (updates: Partial<ResumeJSON>, note?: string) => {
      const updated = { ...latest.current, ...updates };
      historyRef.current?.addEntry(updated, note ?? "Resume updated");
      commit(updated);
    },
    [commit, historyRef]
  );

  const undoResume = useCallback(() => {
    const result = historyRef.current?.undo();
    if (result) commit(result);
  }, [commit, historyRef]);

  const redoResume = useCallback(() => {
    const result = historyRef.current?.redo();
    if (result) commit(result);
  }, [commit, historyRef]);

  useEffect(() => {
    if (customization.fontFamily)
      loadGoogleFont(customization.fontFamily, { full: true });
  }, [customization.fontFamily]);

  const value = useMemo<ResumeEditorContextType>(
    () => ({
      resume,
      customization,
      contentType: "resume",
      historyRef,
      updateResumeState,
      // The look is not editable on the profile page.
      updateCustomizationState: () => {},
      undoResume,
      redoResume,
    }),
    [
      resume,
      customization,
      historyRef,
      updateResumeState,
      undoResume,
      redoResume,
    ]
  );

  return (
    <ResumeEditorContext.Provider value={value}>
      {children}
    </ResumeEditorContext.Provider>
  );
}
