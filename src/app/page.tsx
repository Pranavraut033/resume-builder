"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { getAllJob } from "@/actions/job";
import { NoJobsYet } from "@/components/home/EmptyState";
import SampleBanner from "@/components/home/SampleBanner";
import SetupModal from "@/components/home/SetupModal";
import { SETUP_QUERY } from "@/components/home/SetupSteps";
import { PageHeader, Skeleton } from "@/components/ui";
import { useProfileSelection } from "@/hooks/useProfileSelection";

import JobTableClient from "../components/home/JobTableClient";

export default function Home() {
  const { selectedProfileId } = useProfileSelection();
  const { data: jobList = [], isLoading } = useQuery({
    queryKey: ["jobs", selectedProfileId],
    queryFn: () => getAllJob(selectedProfileId),
  });

  const { data: setup, isLoading: setupLoading } = useQuery(SETUP_QUERY);

  // The rest of the app learns about the assistant's profile and job right away.
  const queryClient = useQueryClient();
  const settingUp = Boolean(setup?.material);
  const hasProfile = setup?.hasProfile ?? false;
  const readyJobId = setup?.jobId ?? null;
  useEffect(() => {
    if (!settingUp || (!hasProfile && readyJobId === null)) return;
    for (const key of ["profiles", "profile", "jobs"]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  }, [settingUp, hasProfile, readyJobId, queryClient]);

  const jobs = jobList.filter((j) => j.status !== "BOOKMARKED");

  const totalApplied = jobs.filter(
    (j) => j.status.toUpperCase() !== "DRAFT"
  ).length;
  const interviews = jobs.filter((j) => j.status === "INTERVIEW").length;
  const offers = jobs.filter((j) => j.status === "OFFER").length;
  const successRate =
    totalApplied > 0 ? Math.round((offers / totalApplied) * 100) : 0;

  // First run, or a setup under way (also beside the sample job).
  const canSetup =
    setup != null && (setup.material !== null || !setup.hasProfile);
  const showSetup = canSetup && !isLoading && (settingUp || jobs.length === 0);

  return (
    <div className="space-y-6">
      <SampleBanner
        offerSetup={setup != null && !setup.material && !setup.hasProfile}
      />
      <PageHeader
        title="Jobs"
        description={
          jobs.length > 0 && (
            <span className="tabular-nums">
              {totalApplied} applied · {interviews} interviews · {successRate}%
              offers
            </span>
          )
        }
      />
      {setup != null && <SetupModal showCard={showSetup} />}
      {isLoading || setupLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : (
        jobs.length > 0 && <JobTableClient jobs={jobs} />
      )}
      {!isLoading && !setupLoading && !showSetup && jobs.length === 0 && (
        <NoJobsYet />
      )}
    </div>
  );
}
