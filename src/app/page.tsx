"use client";

import { useQuery } from "@tanstack/react-query";

import { getAllJob } from "@/actions/job";
import SampleBanner from "@/components/home/SampleBanner";
import { PageHeader, Skeleton } from "@/components/ui";
import { useProfileSelection } from "@/hooks/useProfileSelection";

import JobTableClient from "../components/home/JobTableClient";

export default function Home() {
  const { selectedProfileId } = useProfileSelection();
  const { data: jobList = [], isLoading } = useQuery({
    queryKey: ["jobs", selectedProfileId],
    queryFn: () => getAllJob(selectedProfileId),
  });

  const jobs = jobList.filter((j) => j.status !== "BOOKMARKED");

  const totalApplied = jobs.filter((j) => j.status !== "DRAFT").length;
  const interviews = jobs.filter((j) => j.status === "INTERVIEW").length;
  const offers = jobs.filter((j) => j.status === "OFFER").length;
  const successRate =
    totalApplied > 0 ? Math.round((offers / totalApplied) * 100) : 0;

  return (
    <div className="space-y-6">
      <SampleBanner />
      <PageHeader
        title="Jobs"
        description={
          <span className="tabular-nums">
            {totalApplied} applied · {interviews} interviews · {successRate}%
            offers
          </span>
        }
        className="mb-0"
      />
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : (
        <JobTableClient jobs={jobs} />
      )}
    </div>
  );
}
