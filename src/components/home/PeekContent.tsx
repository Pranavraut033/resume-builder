import Link from "next/link";

import { JobRecord } from "@/actions/job";
import CompanyAvatar from "@/components/CompanyAvatar";
import { Icon } from "@/components/ui/Icon";
import { JobDetailsJSON } from "@/types/resume";

import { StatusBadge } from "./StatusControls";

function PeekList({
  title,
  items,
}: {
  title: string;
  items: string[] | null | undefined;
}) {
  if (!items || items.length === 0) return null;
  return (
    <div>
      <h4 className="text-agent-on-surface-variant text-xs font-semibold tracking-wide uppercase">
        {title}
      </h4>
      <ul className="text-agent-on-surface mt-2 space-y-1 text-sm">
        {items.slice(0, 4).map((item) => (
          <li key={item} className="flex items-start gap-2">
            <span className="bg-agent-primary-fixed-dim mt-1 h-1.5 w-1.5 shrink-0 rounded-full" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PeekContent({
  job,
  details,
  onClose,
}: {
  job: JobRecord;
  details: JobDetailsJSON | null;
  onClose: () => void;
}) {
  return (
    <div className="space-y-4">
      <header className="bg-agent-surface-container flex flex-col gap-3 rounded-xl p-4">
        <div className="flex items-center gap-4">
          <CompanyAvatar name={job.company?.name} size={56} />
          <div>
            <p className="text-agent-on-surface text-lg font-semibold">
              {job.role}
            </p>
            <p className="text-agent-on-surface-variant text-sm">
              {job.company?.name ?? "Unknown company"}
            </p>
            {job.url && (
              <a
                href={job.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-agent-primary mt-1 flex items-center gap-1.5 text-xs hover:underline"
              >
                <Icon name="link" size={14} />
                <span>{job.url}</span>
              </a>
            )}
          </div>
          <div className="ml-auto">
            <StatusBadge status={job.status} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/job/${job.id}`}
            className="text-agent-primary text-sm underline transition-opacity hover:opacity-70"
            onClick={() => onClose()}
          >
            Edit details
          </Link>
          <Link
            href={`/resume/${job.id}`}
            className="text-agent-primary text-sm underline transition-opacity hover:opacity-70"
            onClick={() => onClose()}
          >
            Open resume
          </Link>
          <Link
            href={`/cover-letter/${job.id}`}
            className="text-agent-primary text-sm underline transition-opacity hover:opacity-70"
            onClick={() => onClose()}
          >
            Open cover letter
          </Link>
        </div>
      </header>

      <section>
        <h3 className="text-agent-on-surface-variant text-xs font-semibold tracking-wide uppercase">
          Description
        </h3>
        <p className="text-agent-on-surface mt-2 text-sm whitespace-pre-line">
          {job.description}
        </p>
      </section>

      {details ? (
        <div className="grid gap-4 md:grid-cols-2">
          <PeekList
            title="Responsibilities"
            items={details.responsibilities.core_responsibilities}
          />
          <PeekList
            title="Must-have skills"
            items={details.requirements.primary_technologies}
          />
          <PeekList
            title="Nice-to-have"
            items={details.nice_to_have.domain_interest}
          />
          <PeekList title="Benefits" items={details.benefits.flexibility} />
        </div>
      ) : (
        <p className="text-agent-on-surface-variant text-sm">
          Structured job details are not available for this entry.
        </p>
      )}
    </div>
  );
}
