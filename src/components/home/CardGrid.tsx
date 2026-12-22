import { useRouter } from "next/navigation";

import { JobRecord } from "@/actions/job";
import CompanyAvatar from "@/components/CompanyAvatar";
import { Icon } from "@/components/ui/Icon";
import { formatTimestamp } from "@/lib";
import cn from "@/lib/cn";
import { JobStatus } from "@/types/job";

import { IconButton } from "./Buttons";
import { StatusSelector, StatusBadge } from "./StatusControls";

export default function CardGrid({
  jobs,
  onPeek,
  onStatusChange,
  onDelete,
  onToggleHidden,
  statusLoadingId,
  deleteLoadingId,
  hideLoadingId,
}: {
  jobs: JobRecord[];
  onPeek: (job: JobRecord) => void;
  onStatusChange: (jobId: number, status: JobStatus) => Promise<void> | void;
  onDelete: (jobId: number) => Promise<void> | void;
  onToggleHidden: (jobId: number) => Promise<void> | void;
  statusLoadingId: number | null;
  deleteLoadingId: number | null;
  hideLoadingId: number | null;
}) {
  const router = useRouter();

  return (
    <div className="stagger-in grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {jobs.map((job) => (
        <article
          key={job.id}
          onClick={() => router.push(`/job/${job.id}`)}
          className={cn(
            "bg-agent-surface-lowest shadow-agent-card border-agent-outline-variant cursor-pointer space-y-3 rounded-xl border p-4 transition-colors duration-150 ease-out hover:-translate-y-0.5",
            // filter, not opacity: the stagger-in animation holds opacity at 1
            job.hiddenAt && "filter-[opacity(55%)]"
          )}
        >
          <div className="flex items-start gap-3">
            <CompanyAvatar name={job.company?.name} size={48} />
            <div className="flex-1">
              <p className="text-agent-on-surface text-sm font-semibold">
                {job.company?.name ?? "Unknown"}
              </p>
              <p className="text-agent-on-surface-variant text-xs">
                {job.role}
              </p>
              {job.url && (
                <a
                  href={job.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-agent-primary mt-1 flex items-center gap-1.5 text-xs hover:underline"
                >
                  <Icon name="link" size={12} />
                  <span className="flex-1 truncate">Source</span>
                </a>
              )}
            </div>
            <StatusBadge status={job.status} />
          </div>
          <p className="text-agent-on-surface-variant line-clamp-3 text-sm">
            {job.description}
          </p>
          <div
            className="flex flex-wrap items-center gap-2"
            onClick={(event) => event.stopPropagation()}
          >
            <StatusSelector
              value={job.status}
              disabled={statusLoadingId === job.id}
              onChange={(nextStatus) => onStatusChange(job.id, nextStatus)}
            />
            <span className="text-agent-outline text-xs">
              Updated {formatTimestamp(job.updatedAt)}
            </span>
          </div>
          <div
            className="flex flex-wrap items-center gap-2"
            onClick={(event) => event.stopPropagation()}
          >
            <IconButton label="Peek job" onClick={() => onPeek(job)}>
              <Icon name="eye" size={18} />
            </IconButton>
            <IconButton
              label={job.hiddenAt ? "Unhide job" : "Hide job"}
              onClick={() => onToggleHidden(job.id)}
              disabled={hideLoadingId === job.id}
            >
              {hideLoadingId === job.id ? (
                <Icon name="spinner" size={18} className="animate-spin" />
              ) : (
                <Icon name="eyeOff" size={18} />
              )}
            </IconButton>
            <IconButton
              label="Delete job"
              onClick={() => onDelete(job.id)}
              disabled={deleteLoadingId === job.id}
            >
              {deleteLoadingId === job.id ? (
                <Icon name="spinner" size={18} className="animate-spin" />
              ) : (
                <Icon name="trash" size={18} />
              )}
            </IconButton>
          </div>
        </article>
      ))}
    </div>
  );
}
