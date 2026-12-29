import { Button, Icon } from "@/components/ui";
import { cn } from "@/lib/cn";
import { EXAMPLE_JOBS, ExampleJob } from "@/lib/setup/resumeStrips";

/** First screen: put a job on the example page and see it change. No input. */
export default function SetupIntro({
  job,
  onJob,
  onStart,
  onExample,
  busy,
}: {
  job: ExampleJob | null;
  onJob: (job: ExampleJob | null) => void;
  onStart: () => void;
  onExample: () => void;
  busy: boolean;
}) {
  return (
    <>
      <p className="text-agent-on-surface-variant text-sm">
        Put a job on the page and watch it change:
      </p>
      <div className="grid gap-3">
        {(Object.keys(EXAMPLE_JOBS) as ExampleJob[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={job === id}
            onClick={() => onJob(job === id ? null : id)}
            className={cn(
              "text-agent-on-surface focus-visible:ring-agent-primary focus-visible:ring-offset-agent-surface flex items-center justify-between gap-3 rounded-xl border-2 px-5 py-3.5 text-left transition-[translate,scale,background-color,border-color] duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-98",
              job === id
                ? "border-agent-primary bg-agent-surface-highest translate-x-3"
                : "border-agent-outline-variant bg-agent-surface-container hover:bg-agent-surface-high hover:translate-x-1"
            )}
          >
            <span>
              <span className="block text-sm font-semibold">
                {EXAMPLE_JOBS[id].title}
              </span>
              <span className="mt-0.5 block text-xs opacity-80">
                {EXAMPLE_JOBS[id].note}
              </span>
            </span>
            <Icon name={job === id ? "check" : "arrowRight"} size={18} />
          </button>
        ))}
      </div>
      <p className="text-agent-on-surface-variant text-xs">
        Your own AI does the writing, such as Claude, ChatGPT or Gemini. It can
        add a cover letter and say honestly how well you match.
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button
          className="shadow-key!"
          onClick={onStart}
          disabled={busy}
          autoFocus
        >
          Now with mine
          <Icon name="arrowRight" size={18} />
        </Button>
        <button
          type="button"
          disabled={busy}
          onClick={onExample}
          className="text-agent-primary focus-visible:ring-agent-primary rounded text-sm underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 disabled:opacity-50"
        >
          Look around first
        </button>
      </div>
    </>
  );
}
