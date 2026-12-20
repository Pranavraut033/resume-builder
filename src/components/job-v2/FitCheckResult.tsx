import cn from "@/lib/cn";
import { FitCheckJSON, FitLevel } from "@/types/fitCheck";

// Same 4-tier emerald/sky/amber/rose scale DeepAnalysisPanel uses for score
// bands — strong reuses "good", mismatch reuses "bad".
export const FIT_LEVEL_META: Record<
  FitLevel,
  { label: string; classes: string }
> = {
  strong: {
    label: "Strong fit",
    classes: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  stretch: {
    label: "Stretch fit",
    classes: "bg-sky-100 text-sky-800 border-sky-200",
  },
  reach: {
    label: "Reach",
    classes: "bg-amber-100 text-amber-800 border-amber-200",
  },
  mismatch: {
    label: "Mismatch",
    classes: "bg-rose-100 text-rose-800 border-rose-200",
  },
};

/**
 * Renders a completed FitCheckJSON: fit-level badge + the reader's
 * first-impression paragraph. Pure presentation: the Review drawer and
 * /bookmarks (expandable panel) both render it from the persisted blob.
 */
export function FitCheckResult({ result }: { result: FitCheckJSON }) {
  return (
    <div className="border-agent-outline-variant bg-agent-surface-lowest rounded-lg border p-3">
      <span
        className={cn(
          "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
          FIT_LEVEL_META[result.fit_level].classes
        )}
      >
        {FIT_LEVEL_META[result.fit_level].label}
      </span>
      <p className="text-agent-on-surface mt-2 text-sm">
        {result.first_impression}
      </p>
    </div>
  );
}
