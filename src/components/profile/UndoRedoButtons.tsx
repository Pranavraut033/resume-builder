"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useResumeEditor } from "@/contexts/ResumeEditorContext";

/** Undo / redo for the resume in the surrounding `ResumeEditorContext`. */
export function UndoRedoButtons() {
  const { historyRef, undoResume, redoResume } = useResumeEditor();
  const [can, setCan] = useState({ undo: false, redo: false });

  useEffect(() => {
    const history = historyRef.current;
    if (!history) return;
    const listener = (undo: boolean, redo: boolean) => setCan({ undo, redo });
    history.addHistoryChangeListener(listener);
    return () => history.removeHistoryChangeListener(listener);
  }, [historyRef]);

  return (
    <div className="flex gap-2">
      <Button
        variant="ghost"
        size="sm"
        className="hit-area"
        aria-label="Undo"
        title="Undo"
        disabled={!can.undo}
        onClick={undoResume}
        icon={<Icon name="undo" className="h-4 w-4" />}
      />
      <Button
        variant="ghost"
        size="sm"
        className="hit-area"
        aria-label="Redo"
        title="Redo"
        disabled={!can.redo}
        onClick={redoResume}
        icon={<Icon name="redo" className="h-4 w-4" />}
      />
    </div>
  );
}
