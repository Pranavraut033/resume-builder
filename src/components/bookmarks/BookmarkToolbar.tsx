"use client";

import { useState } from "react";

import { FIT_LEVEL_META } from "@/components/job-v2/FitCheckResult";
import { Button, SearchInput } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";
import cn from "@/lib/cn";
import { FitLevel } from "@/types/fitCheck";

const FIT_LEVELS = Object.keys(FIT_LEVEL_META) as FitLevel[];
export const CLEANUP_AGE_OPTIONS = [30, 60, 90] as const;

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors",
        active
          ? "border-agent-primary bg-agent-primary text-agent-on-primary"
          : "border-agent-outline-variant bg-agent-surface-lowest text-agent-on-surface-variant hover:text-agent-on-surface"
      )}
    >
      {children}
    </button>
  );
}

interface BookmarkToolbarProps {
  urlInput: string;
  onUrlInputChange: (value: string) => void;
  onAdd: () => void;
  canAdd: boolean;

  search: string;
  onSearchChange: (value: string) => void;

  fitLevels: FitLevel[];
  onToggleFitLevel: (level: FitLevel) => void;

  cleanupDays: number;
  onCleanupDaysChange: (days: number) => void;
  onCleanup: () => void;
  cleanupCount: number;
}

export default function BookmarkToolbar({
  urlInput,
  onUrlInputChange,
  onAdd,
  canAdd,
  search,
  onSearchChange,
  fitLevels,
  onToggleFitLevel,
  cleanupDays,
  onCleanupDaysChange,
  onCleanup,
  cleanupCount,
}: BookmarkToolbarProps) {
  const [addExpanded, setAddExpanded] = useState(false);

  return (
    <div className="space-y-3">
      {/* Add URL — collapses to a single-line affordance until focused */}
      {addExpanded ? (
        <>
          <textarea
            autoFocus
            value={urlInput}
            onChange={(e) => onUrlInputChange(e.target.value)}
            onBlur={() => !urlInput.trim() && setAddExpanded(false)}
            rows={3}
            placeholder="https://example.com/job-posting (one per line, or comma-separated)"
            className="border-agent-outline-variant placeholder:text-agent-on-surface-variant focus:border-agent-primary focus:ring-agent-primary bg-agent-surface-lowest text-agent-on-surface w-full resize-none rounded-lg border px-4 py-3 text-sm focus:ring-1 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onUrlInputChange("");
                setAddExpanded(false);
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onAdd();
                setAddExpanded(false);
              }}
              disabled={!canAdd}
            >
              Add
            </Button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setAddExpanded(true)}
          className="text-agent-on-surface-variant hover:border-agent-primary hover:text-agent-primary border-agent-outline-variant flex w-full items-center gap-1.5 rounded-lg border border-dashed px-4 py-2.5 text-left text-sm transition-colors duration-150 ease-out"
        >
          <Icon name="plus" size={16} />
          Paste a job posting URL…
        </button>
      )}

      {/* Search + filters + cleanup */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={onSearchChange}
          placeholder="Search company or role"
          label="Search bookmarks"
          className="min-w-48 flex-1"
        />
        {FIT_LEVELS.map((level) => (
          <Chip
            key={level}
            active={fitLevels.includes(level)}
            onClick={() => onToggleFitLevel(level)}
          >
            {FIT_LEVEL_META[level].label}
          </Chip>
        ))}
        <select
          value={cleanupDays}
          onChange={(e) => onCleanupDaysChange(Number(e.target.value))}
          className="border-agent-outline-variant bg-agent-surface-lowest text-agent-on-surface-variant rounded-lg border px-2 py-1.5 text-xs font-medium focus:outline-none"
        >
          {CLEANUP_AGE_OPTIONS.map((days) => (
            <option key={days} value={days}>
              Older than {days}d
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onCleanup}
          disabled={cleanupCount === 0}
          className="border-agent-outline-variant text-agent-on-surface-variant flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ease-out hover:border-red-300 hover:text-red-500 disabled:opacity-40"
        >
          <Icon name="trash" size={13} />
          Delete old{cleanupCount > 0 ? ` (${cleanupCount})` : ""}
        </button>
      </div>
    </div>
  );
}
