"use client";

import { useEffect, useRef, useState } from "react";

import { saveSetup } from "@/actions/setup";
import { Button, Icon } from "@/components/ui";
import { cn } from "@/lib/cn";
import { MIN_TEXT, readResumeFile } from "@/lib/setup/readResumeFile";
import { useSetupStore } from "@/store/setupStore";

import type { SetupMaterial } from "@/lib/setup/setupMaterial";

const FIELD =
  "focus-visible:ring-primary-800 w-full border-neutral-400 bg-white text-neutral-900 placeholder:text-neutral-600 rounded-lg border px-4 py-3 text-sm focus:outline-none focus-visible:ring-2";
const LINK =
  "text-primary-800 focus-visible:ring-primary-800 rounded bg-white px-2 text-sm underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2";

/**
 * Lies on the page: choose, drop or paste one resume. No AI. Fixed colours,
 * because the paper stays white in the dark theme.
 */
export default function ResumeScreen({
  saved,
  onSaved,
}: {
  saved: SetupMaterial["resume"];
  onSaved: () => Promise<unknown>;
}) {
  const { draft: text, setDraft } = useSetupStore();
  const [typing, setTyping] = useState(text !== "");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = async (read: () => Promise<{ name: string; text: string }>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const resume = await read();
      await saveSetup(resume).catch(() => {
        throw new Error("Couldn't save this. Try again.");
      });
      setDraft("");
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read this file.");
    } finally {
      setBusy(false);
    }
  };
  const takeFile = (file: File | undefined) => {
    if (!file) return;
    void save(async () => ({
      name: file.name,
      text: await readResumeFile(file),
    }));
  };
  const takeText = (value: string) => {
    if (value.trim().length < MIN_TEXT) {
      setError("That's only a line. Paste the whole resume.");
      return;
    }
    void save(async () => ({ name: "Pasted resume", text: value.trim() }));
  };

  // Paste works anywhere on this screen, for a copied file or copied text.
  const onPaste = useRef<(e: ClipboardEvent) => void>(() => {});
  useEffect(() => {
    onPaste.current = (e) => {
      if ((e.target as Element | null)?.closest?.("input, textarea")) return;
      const file = e.clipboardData?.files[0];
      if (file) takeFile(file);
      else takeText(e.clipboardData?.getData("text") ?? "");
    };
  });
  useEffect(() => {
    const listener = (e: ClipboardEvent) => onPaste.current(e);
    document.addEventListener("paste", listener);
    return () => document.removeEventListener("paste", listener);
  }, []);

  return (
    <div className="flex min-h-full flex-col gap-3">
      {saved && (
        <div className="flex items-center gap-3 rounded-lg border border-neutral-400 bg-white px-4 py-3">
          <Icon name="check" size={16} className="shrink-0 text-green-700" />
          <span className="min-w-0 flex-1 truncate text-sm">{saved.name}</span>
          <Button size="sm" onClick={() => void onSaved()} autoFocus>
            Keep this
          </Button>
        </div>
      )}
      {typing ? (
        <>
          <textarea
            autoFocus
            className={cn(FIELD, "min-h-48 flex-1 resize-none")}
            aria-label="Resume text"
            aria-describedby="setup-resume-error"
            placeholder="Paste or type your resume"
            value={text}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button onClick={() => takeText(text)} disabled={busy}>
            {busy ? "Saving…" : "Next"}
          </Button>
        </>
      ) : (
        <>
          <button
            type="button"
            autoFocus={!saved}
            aria-busy={busy}
            aria-describedby="setup-resume-error"
            onClick={() => !busy && fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              takeFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "hover:border-primary-800 focus-visible:ring-primary-800 flex w-full flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-colors focus:outline-none focus-visible:ring-2 active:bg-neutral-200/80",
              over
                ? "border-primary-800 bg-primary-100/80"
                : "border-neutral-500 bg-white/60 hover:bg-white/30"
            )}
          >
            <span className="flex flex-col items-center gap-2 rounded-lg bg-white px-6 py-4">
              <Icon name="fileText" size={32} className="text-primary-800" />
              <span className="text-base font-semibold">
                {busy
                  ? "Reading…"
                  : saved
                    ? "Use a different PDF"
                    : "Drop your PDF here"}
              </span>
              <span className="text-xs text-neutral-600">
                or click to choose it
              </span>
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.txt,.md,application/pdf"
            aria-label="Resume file"
            className="hidden"
            onChange={(e) => {
              takeFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </>
      )}
      <p
        id="setup-resume-error"
        role="alert"
        className="bg-white text-center text-sm text-red-700 empty:hidden"
      >
        {error}
      </p>
      <p className="flex flex-wrap justify-center gap-x-6 gap-y-2">
        <button
          type="button"
          className={LINK}
          onClick={() => {
            setTyping(!typing);
            setError(null);
          }}
        >
          {typing ? "Choose a PDF instead" : "Paste text instead"}
        </button>
      </p>
    </div>
  );
}
