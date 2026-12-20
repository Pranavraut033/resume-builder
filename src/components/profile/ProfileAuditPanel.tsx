"use client";

import { getValueByPointer } from "fast-json-patch";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { AccordionSection } from "@/components/ui";
import { Button } from "@/components/ui/Button";
import { useResumeEditor } from "@/contexts/ResumeEditorContext";
import useProfileAudit from "@/hooks/useProfileAudit";
import { auditProfile, ProfileAuditFinding } from "@/lib/profile/auditProfile";
import {
  findingsToPromptLines,
  guardAiFindings,
} from "@/lib/profile/guardAudit";
import { applyResumeOps } from "@/lib/resume/editor";
import { useModelStore } from "@/store/modelStore";
import { MergedProfileFinding } from "@/types/profileAudit";
import { ResumeJSON } from "@/types/resume";

const SEEN_KEY = (profileId: number) => `udaan.profileAudit.seen.${profileId}`;

const GROUPS: { severity: ProfileAuditFinding["severity"]; label: string }[] = [
  { severity: "error", label: "Fix" },
  { severity: "warning", label: "Should fix" },
  { severity: "info", label: "Optional" },
];

/**
 * Scrolls the canvas to the entry a path lives in. Canvas entries carry
 * `data-item-id` (e.g. `experience-0`); fields outside an entry (header,
 * summary, skills) have none, so those findings do not scroll.
 * ponytail: entry-level only, not the exact field. Add field focus when the
 * canvas exposes a handle per field.
 */
function scrollToPath(path: string) {
  const [section, index] = path.split("/").slice(1);
  if (index === undefined || !/^\d+$/.test(index)) return;
  document
    .querySelector(`[data-item-id="${section}-${index}"]`)
    ?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function FindingRow({
  finding,
  children,
}: {
  finding: Pick<ProfileAuditFinding, "path" | "title" | "detail" | "market">;
  children?: React.ReactNode;
}) {
  return (
    <li className="border-agent-outline-variant rounded-lg border p-3">
      <button
        type="button"
        onClick={() => scrollToPath(finding.path)}
        className="text-agent-on-surface block w-full text-left text-sm font-semibold"
      >
        {finding.title}
        {finding.market === "de" && (
          <span className="text-agent-on-surface-variant ml-2 text-xs font-normal">
            DE
          </span>
        )}
      </button>
      <p className="text-agent-on-surface-variant mt-1 text-xs">
        {finding.detail}
      </p>
      {children}
    </li>
  );
}

/**
 * The profile check on /profile. Code findings show at once, no AI and no
 * button; the AI wording check runs only on request and only when a built-in
 * model is set. Mount inside `ProfileCanvasProvider`: Apply goes through the
 * canvas's own `updateResumeState`, so undo works.
 */
export function ProfileAuditPanel({
  profileId,
  bare,
}: {
  profileId: number;
  bare?: boolean;
}) {
  const { resume, updateResumeState } = useResumeEditor();
  const hasModel = useModelStore((s) => s.activeModelPair !== null);
  const findings = useMemo(() => auditProfile(resume), [resume]);

  // First visit with this profile id: open, with the one-line pitch.
  const [isNew] = useState(() => {
    try {
      return !window.localStorage.getItem(SEEN_KEY(profileId));
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!isNew) return;
    try {
      window.localStorage.setItem(SEEN_KEY(profileId), "1");
    } catch {
      // Private mode: the pitch shows again next time, nothing else breaks.
    }
  }, [isNew, profileId]);
  const [isOpen, setIsOpen] = useState(isNew);

  const [ai, setAi] = useState<MergedProfileFinding[] | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [applyError, setApplyError] = useState<string | null>(null);
  const [originals, setOriginals] = useState<Map<string, unknown>>(new Map());
  const key = (f: MergedProfileFinding) => `${f.path}|${f.title}`;
  const valueAt = (source: ResumeJSON, path: string): unknown => {
    try {
      return getValueByPointer(source, path);
    } catch {
      return undefined;
    }
  };
  const audit = useProfileAudit({
    onSuccess: ({ result }) => {
      setDismissed(new Set());
      const found = guardAiFindings(resume, result).findings;
      // Remember the text each suggestion was written for: after an edit or a
      // reorder the same path can point at something else.
      setOriginals(
        new Map(found.map((f) => [key(f), valueAt(resume, f.path)]))
      );
      setAi(found);
    },
  });

  const toFix = findings.filter((f) => f.severity !== "info").length;
  const optional = findings.length - toFix;
  const apply = (f: MergedProfileFinding) => {
    const { resume: next, rejected } = applyResumeOps(resume, [
      { op: "replace", path: f.path, value: f.suggestion },
    ]);
    if (rejected.length > 0) {
      setApplyError(`Could not apply: ${rejected[0].reason}`);
      return;
    }
    setApplyError(null);
    updateResumeState(next, "Profile check: apply suggestion");
    setDismissed((d) => new Set(d).add(key(f)));
  };

  // A suggestion can only replace text that is a string there now.
  const canApply = (f: MergedProfileFinding) => {
    const now = valueAt(resume, f.path);
    return (
      Boolean(f.suggestion) &&
      typeof now === "string" &&
      now === originals.get(key(f))
    );
  };

  const shownAi = (ai ?? []).filter((f) => !dismissed.has(key(f)));

  return (
    <AccordionSection
      title={`Profile check · ${toFix} to fix, ${optional} optional`}
      isOpen={isOpen}
      onToggle={() => setIsOpen(!isOpen)}
      bare={bare}
    >
      <div className="space-y-4">
        {isNew && (
          <p className="text-agent-on-surface text-sm font-medium">
            Fix these once and every resume starts from a better base.
          </p>
        )}

        {findings.length === 0 && (
          <p className="text-agent-on-surface-variant text-sm">
            Nothing to fix.
          </p>
        )}
        {GROUPS.map(({ severity, label }) => {
          const group = findings.filter((f) => f.severity === severity);
          if (group.length === 0) return null;
          return (
            <section key={severity} className="space-y-2">
              <h3 className="text-agent-on-surface-variant text-xs font-semibold tracking-wide uppercase">
                {label} ({group.length})
              </h3>
              <ul className="space-y-2">
                {group.map((f) => (
                  <FindingRow key={f.id} finding={f} />
                ))}
              </ul>
            </section>
          );
        })}

        <section className="border-agent-outline-variant space-y-2 border-t pt-3">
          {hasModel ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={audit.isPending}
              onClick={() =>
                audit.mutate({
                  resume,
                  profileFindings: findingsToPromptLines(findings),
                })
              }
            >
              {audit.isPending ? "Checking…" : "Check wording with AI"}
            </Button>
          ) : (
            <p className="text-agent-on-surface-variant text-xs">
              Connect your assistant and ask it to audit your profile.{" "}
              <Link
                href="/settings#assistant"
                className="text-agent-primary underline"
              >
                Settings
              </Link>
            </p>
          )}
          {audit.isError && (
            <p role="alert" className="text-agent-error text-xs">
              {audit.error.message}
            </p>
          )}
          {applyError && (
            <p role="alert" className="text-agent-error text-xs">
              {applyError}
            </p>
          )}
          {ai && shownAi.length === 0 && (
            <p className="text-agent-on-surface-variant text-xs">
              No wording problems left to review.
            </p>
          )}
          <ul className="space-y-2">
            {shownAi.map((f) => (
              <FindingRow key={key(f)} finding={f}>
                {f.question && (
                  <p className="text-agent-on-surface mt-2 text-sm">
                    {f.question}
                  </p>
                )}
                {f.suggestion && (
                  <p className="text-agent-on-surface mt-2 text-sm italic">
                    {f.suggestion}
                  </p>
                )}
                <div className="mt-2 flex gap-2">
                  {canApply(f) && (
                    <Button size="sm" onClick={() => apply(f)}>
                      Apply
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDismissed((d) => new Set(d).add(key(f)))}
                  >
                    Dismiss
                  </Button>
                </div>
              </FindingRow>
            ))}
          </ul>
        </section>
      </div>
    </AccordionSection>
  );
}
