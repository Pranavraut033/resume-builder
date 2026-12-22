import React from "react";

import { formatStatus } from "@/lib";
import cn from "@/lib/cn";
import { JOB_STATUSES, type JobStatus } from "@/types/job";

export function StatusBadge({ status }: { status: JobStatus }) {
  const STATUS_BADGE_CLASSES: Record<JobStatus, string> = {
    BOOKMARKED:
      "bg-agent-surface-container text-agent-on-surface-variant border-agent-outline-variant",
    DRAFT: "bg-[#f1f5f9] text-[#475569] border-[#cbd5e1]",
    APPLIED:
      "bg-agent-secondary-container text-agent-on-secondary-container border-agent-outline-variant",
    INTERVIEW: "bg-[#fef3c7] text-[#92400e] border-[#fcd34d]",
    REJECTED:
      "bg-agent-error-container text-agent-on-error-container border-[#fca5a5]",
    OFFER:
      "bg-agent-tertiary-fixed text-agent-on-tertiary-fixed border-agent-tertiary-fixed-dim",
  };

  return (
    <span
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase",
        STATUS_BADGE_CLASSES[status]
      )}
    >
      {formatStatus(status)}
    </span>
  );
}

export function StatusSelector({
  value,
  onChange,
  disabled,
}: {
  value: JobStatus;
  onChange: (value: JobStatus) => Promise<void> | void;
  disabled?: boolean;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => void onChange(event.target.value as JobStatus)}
      className="bg-agent-surface-container text-agent-on-surface border-agent-outline-variant rounded-lg border px-3 py-1.5 text-xs font-semibold tracking-wide uppercase focus:ring-2 focus:outline-none"
      aria-label="Update job status"
      onClick={(event) => event.stopPropagation()}
    >
      {JOB_STATUSES.filter((status) => status !== "BOOKMARKED").map(
        (status) => (
          <option key={status} value={status}>
            {formatStatus(status)}
          </option>
        )
      )}
    </select>
  );
}
