import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "bg-agent-surface-container animate-pulse rounded-lg",
        className
      )}
    />
  );
}
