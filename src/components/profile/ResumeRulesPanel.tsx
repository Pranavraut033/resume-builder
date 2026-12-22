"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { getResumeRules, setResumeRules } from "@/actions/profile";
import { Icon, SegmentedControl, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import cn from "@/lib/cn";
import { RESUME_RULE_DEFAULTS, ResumeRules } from "@/types/resumeRules";

type HeaderField = NonNullable<ResumeRules["omitHeaderFields"]>[number];
type NumberKey = "maxPages" | "maxProjects" | "maxSkills";

// ponytail: "All" is the schema's max, so no separate "no limit" state.
const CHOICES: { key: NumberKey; label: string; options: number[] }[] = [
  { key: "maxPages", label: "Pages", options: [1, 2, 3] },
  { key: "maxProjects", label: "Projects", options: [1, 2, 3, 5, 10] },
  { key: "maxSkills", label: "Skills", options: [10, 15, 20, 30, 60] },
];
const ALL: Partial<Record<NumberKey, number>> = {
  maxProjects: 10,
  maxSkills: 60,
};

const LEAVE_OFF: { field: HeaderField; label: string }[] = [
  { field: "phone", label: "Phone" },
  { field: "location", label: "Address" },
  { field: "dateOfBirth", label: "Date of birth" },
];

const LABEL = "text-agent-on-surface text-sm";

/** What every resume drafted from this profile should look like. Saves on change. */
export function ResumeRulesPanel({ profileId }: { profileId: number | null }) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const queryKey = ["resumeRules", profileId ?? "default"];
  const { data: rules = RESUME_RULE_DEFAULTS } = useQuery({
    queryKey,
    queryFn: () => getResumeRules(profileId),
  });

  // Takes a change, not the whole object: two quick edits must not each
  // start from the rules as they were at render.
  const save = async (change: (current: ResumeRules) => ResumeRules) => {
    if (profileId === null) return;
    const next = change(
      queryClient.getQueryData<ResumeRules>(queryKey) ?? rules
    );
    queryClient.setQueryData(queryKey, next);
    const result = await setResumeRules(profileId, next);
    if ("error" in result) {
      pushToast({
        title: "Preference not saved",
        description: result.error,
        variant: "error",
      });
      return;
    }
    queryClient.setQueryData(queryKey, result.rules);
  };

  const toggleLeaveOff = (field: HeaderField) =>
    save((current) => {
      const list = current.omitHeaderFields ?? [];
      return {
        ...current,
        omitHeaderFields: list.includes(field)
          ? list.filter((f) => f !== field)
          : [...list, field],
      };
    });

  return (
    <div className="space-y-3">
      <p className="text-agent-on-surface-variant text-xs">
        Each resume Udaan drafts for a job follows these. Your profile itself
        stays complete.
      </p>

      {CHOICES.map(({ key, label, options }) => (
        <div key={key} className="space-y-1.5">
          <p className={LABEL}>{label}</p>
          <SegmentedControl
            ariaLabel={label}
            value={String(rules[key] ?? RESUME_RULE_DEFAULTS[key])}
            onChange={(v) => save((c) => ({ ...c, [key]: Number(v) }))}
            options={options.map((n) => ({
              value: String(n),
              label: n === ALL[key] ? "All" : String(n),
            }))}
            className={cn(
              "grid w-full",
              options.length === 3 ? "grid-cols-3" : "grid-cols-5"
            )}
          />
        </div>
      ))}

      <div className="flex items-center justify-between gap-3">
        <p className={LABEL}>Keep my summary as written</p>
        <Toggle
          label="Keep my summary as written"
          checked={rules.lockSummary ?? false}
          onChange={(lockSummary) => save((c) => ({ ...c, lockSummary }))}
        />
      </div>

      <div className="space-y-1.5">
        <p className={cn(LABEL, "flex items-center gap-1.5")}>
          Leave off
          {/* ponytail: native title tooltip; no tooltip component in the app. */}
          <span
            role="img"
            title="Kept in your profile, but not printed on the resumes Udaan drafts for jobs."
            aria-label="Kept in your profile, but not printed on the resumes Udaan drafts for jobs."
            className="text-agent-on-surface-variant cursor-help"
          >
            <Icon name="info" size={13} />
          </span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {LEAVE_OFF.map(({ field, label }) => {
            const on = rules.omitHeaderFields?.includes(field) ?? false;
            return (
              <button
                key={field}
                type="button"
                aria-pressed={on}
                onClick={() => void toggleLeaveOff(field)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs transition-colors duration-150 ease-out",
                  on
                    ? "border-agent-primary bg-agent-primary-container text-agent-on-primary-container"
                    : "border-agent-outline-variant text-agent-on-surface-variant hover:bg-agent-surface-container"
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
