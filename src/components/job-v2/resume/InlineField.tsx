"use client";

import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  type KeyboardEvent,
} from "react";

import cn from "@/lib/cn";
import { fromDateInputValue, toDateInputValue } from "@/lib/date";

type FieldType = "text" | "textarea" | "bullet" | "date";

interface InlineFieldProps {
  value: string;
  onChange: (value: string) => void;
  fieldType?: FieldType;
  placeholder?: string;
  className?: string;
  /** Extra classes applied only to the rendered (non-edit) display */
  displayClassName?: string;
  /** Render-prop for custom display (useful for styled spans) */
  renderDisplay?: (value: string) => React.ReactNode;
  disabled?: boolean;
}

/**
 * InlineField — click-to-edit wrapper.
 *
 * When unfocused it renders exactly as the surrounding template styles it.
 * When focused it overlays an <input> or <textarea> with identical sizing.
 * Blur or Enter commits; Escape cancels.
 */
export function InlineField({
  value,
  onChange,
  fieldType = "text",
  placeholder = "Click to edit…",
  className,
  displayClassName,
  renderDisplay,
  disabled = false,
}: InlineFieldProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  // `value` can be replaced by a refetch while the field is open. Compare with
  // what editing started from, or an untouched draft would undo that change.
  const startValue = useRef(value);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);

  const startEdit = useCallback(() => {
    if (disabled) return;
    setDraft(value);
    startValue.current = value;
    setIsEditing(true);
  }, [disabled, value]);

  const commit = useCallback(() => {
    setIsEditing(false);
    if (draft !== startValue.current) onChange(draft);
  }, [draft, onChange]);

  const cancel = useCallback(() => {
    setIsEditing(false);
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      // Move cursor to end (unsupported on some input types, e.g. "month")
      if (
        inputRef.current instanceof HTMLInputElement &&
        fieldType !== "date"
      ) {
        inputRef.current.selectionStart = inputRef.current.value.length;
        inputRef.current.selectionEnd = inputRef.current.value.length;
      }
    }
  }, [isEditing, fieldType]);

  const resizeTextarea = useCallback((el: HTMLTextAreaElement) => {
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  const resizeInput = useCallback(
    (el: HTMLInputElement) => {
      el.style.width =
        fieldType === "date"
          ? "11ch"
          : `${Math.max(el.value.length || placeholder.length, 3)}ch`;
    },
    [placeholder, fieldType]
  );

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!isEditing || !el) return;
    if (el instanceof HTMLTextAreaElement) resizeTextarea(el);
    else if (el instanceof HTMLInputElement) resizeInput(el);
  }, [isEditing, draft, resizeTextarea, resizeInput]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
      }
      if (e.key === "Enter" && fieldType !== "textarea") {
        e.preventDefault();
        commit();
      }
    },
    [cancel, commit, fieldType]
  );

  const sharedEditClasses =
    "bg-transparent outline-none ring-1 ring-agent-primary rounded-sm px-0.5 -mx-0.5 resize-none";

  if (isEditing) {
    if (fieldType === "textarea" || fieldType === "bullet") {
      return (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            resizeTextarea(e.target);
          }}
          onBlur={commit}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          className={cn(sharedEditClasses, "w-full", className)}
          style={{
            lineHeight: "inherit",
            font: "inherit",
            overflowY: "hidden",
          }}
        />
      );
    }

    return (
      <input
        ref={inputRef as React.RefObject<HTMLInputElement>}
        type={fieldType === "date" ? "date" : "text"}
        value={fieldType === "date" ? toDateInputValue(draft) : draft}
        onChange={(e) => {
          const next =
            fieldType === "date"
              ? fromDateInputValue(e.target.value)
              : e.target.value;
          setDraft(next);
          resizeInput(e.target);
        }}
        onBlur={commit}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={cn(sharedEditClasses, className)}
        style={{ font: "inherit" }}
      />
    );
  }

  return (
    <span
      role="button"
      tabIndex={disabled ? -1 : 0}
      onClick={startEdit}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") startEdit();
      }}
      title={disabled ? undefined : "Click to edit"}
      aria-label={disabled ? undefined : `Edit: ${value || placeholder}`}
      className={cn(
        // Render as plain inline text so it flows exactly like the value it
        // replaces — inline-block here collapses to min-width inside the
        // templates' block layout and breaks wrapping.
        "cursor-text rounded-sm box-decoration-clone transition-all duration-100",
        !disabled &&
          "hover:ring-agent-primary/40 hover:bg-agent-primary/5 hover:ring-1",
        !value && "text-agent-on-surface-variant opacity-50",
        className,
        displayClassName
      )}
    >
      {renderDisplay
        ? renderDisplay(value)
        : value || <span className="italic opacity-50">{placeholder}</span>}
    </span>
  );
}
