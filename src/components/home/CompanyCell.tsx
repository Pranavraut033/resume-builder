import { JobRecord } from "@/actions/job";
import CompanyAvatar from "@/components/CompanyAvatar";

export default function CompanyCell({ job }: { job: JobRecord }) {
  return (
    <div className="flex items-center gap-3">
      <CompanyAvatar name={job.company?.name} size={40} />
      <div>
        <p className="text-agent-on-surface text-sm font-semibold">
          {job.company?.name ?? "Unknown"}
        </p>
        <p className="text-agent-on-surface-variant text-xs">
          {job.company?.locationCity ?? "—"}
        </p>
      </div>
    </div>
  );
}
