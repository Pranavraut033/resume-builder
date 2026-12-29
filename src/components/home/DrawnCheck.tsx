import { cn } from "@/lib/cn";

/** A tick that draws itself once when it appears. Pair it with text. */
export default function DrawnCheck({
  ring = false,
  className,
}: {
  ring?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={ring ? 1.5 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
    >
      {ring && (
        <path
          pathLength={1}
          className="animate-draw-ring"
          d="M12 1.5a10.5 10.5 0 1 1 0 21a10.5 10.5 0 1 1 0-21"
        />
      )}
      <path
        pathLength={1}
        className={ring ? "animate-draw-late" : "animate-draw"}
        d={ring ? "M7.2 12.5l3.4 3.4L17 8.9" : "M4 12l5 5L20 6"}
      />
    </svg>
  );
}
