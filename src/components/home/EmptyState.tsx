import Link from "next/link";
import { ReactNode } from "react";

/** Dashboard message when there is nothing to list. */
export default function EmptyState({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="border-agent-outline-variant bg-agent-surface-low space-y-3 rounded-xl border-2 border-dashed p-8 text-center">
      <h2 className="text-agent-on-surface text-lg font-semibold">{title}</h2>
      {children}
    </div>
  );
}

export function NoJobsYet() {
  return (
    <EmptyState title="No jobs yet">
      <Link
        href="/job/new"
        className="bg-agent-primary text-agent-on-primary hover:bg-agent-primary-container inline-block rounded-lg px-4 py-2 text-sm font-medium transition-colors"
      >
        Add your first job
      </Link>
    </EmptyState>
  );
}
