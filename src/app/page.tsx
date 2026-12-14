"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import { getAllJob } from "@/actions/job";
import ArrowRightIcon from "@/components/icons/ArrowRightIcon";
import BoltIcon from "@/components/icons/BoltIcon";
import CalendarIcon from "@/components/icons/CalendarIcon";
import SendIcon from "@/components/icons/SendIcon";
import TrendingUpIcon from "@/components/icons/TrendingUpIcon";
import { Alert } from "@/components/ui/Alert";
import { useProfileSelection } from "@/hooks/useProfileSelection";
import { useModelStore } from "@/store/modelStore";

import JobTableClient from "../components/home/JobTableClient";

const AI_BANNER_DISMISSED = "udaan.aiBannerDismissed";

/** Nudges first-run users to the no-API-key paths. Hidden once a model is
 * picked or the user dismisses it (Claude Desktop/Codex users never pick an
 * in-app model, so they need the dismiss). */
function ConnectAiBanner() {
  const activeModelPair = useModelStore((s) => s.activeModelPair);
  const [dismissed, setDismissed] = useState(false);
  // localStorage only exists client-side; the server snapshot hides it.
  const storedDismissed = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(AI_BANNER_DISMISSED) === "1",
    () => true
  );
  const show = !activeModelPair && !dismissed && !storedDismissed;
  if (!show) return null;
  return (
    <Alert
      variant="info"
      onDismiss={() => {
        localStorage.setItem(AI_BANNER_DISMISSED, "1");
        setDismissed(true);
      }}
    >
      Use the ChatGPT, Claude or Gemini subscription you already have. No API
      key needed.{" "}
      <Link href="/settings/mcp" className="font-semibold underline">
        Connect your AI
      </Link>
    </Alert>
  );
}

export default function Home() {
  const { selectedProfileId } = useProfileSelection();
  const { data: jobList = [] } = useQuery({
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
      <ConnectAiBanner />
      {/* Page header */}
      <div className="flex items-start justify-between">
        <div>
          <h1
            className="text-2xl font-bold"
            style={{ color: "var(--color-agent-on-bg)" }}
          >
            Job Dashboard
          </h1>
          <p
            className="mt-1 text-sm"
            style={{ color: "var(--color-agent-on-surface-variant)" }}
          >
            Manage your active applications and generated assets.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* <button
            type="button"
            className="flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors hover:opacity-80"
            style={{
              borderColor: "var(--color-agent-outline-variant)",
              color: "var(--color-agent-on-surface-variant)",
              background: "var(--color-agent-surface-lowest)",
            }}
          >
            <UploadIcon width="15" height="15" />
            Export Report
          </button> */}
          <Link
            href="/job/new"
            className="flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-90"
            style={{
              background:
                "linear-gradient(135deg, var(--color-agent-primary), var(--color-agent-primary-container))",
              color: "var(--color-agent-on-primary)",
            }}
          >
            <BoltIcon width="15" height="15" />
            Quick Draft
          </Link>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard
          label="Total Applied"
          value={totalApplied}
          icon={<SendIcon width="18" height="18" />}
        />
        <StatCard
          label="Interviews"
          value={interviews}
          icon={<CalendarIcon width="18" height="18" />}
        />
        <StatCard
          label="Success Rate"
          value={`${successRate}%`}
          icon={<TrendingUpIcon width="18" height="18" />}
        />
      </div>

      {/* Recent applications section */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2
            className="text-base font-semibold"
            style={{ color: "var(--color-agent-on-surface)" }}
          >
            Recent Applications
          </h2>
          <Link
            href="/job/new"
            className="flex items-center gap-1 text-sm font-medium transition-opacity hover:opacity-70"
            style={{ color: "var(--color-agent-primary)" }}
          >
            Show All Applications
            <ArrowRightIcon width="14" height="14" />
          </Link>
        </div>
        <JobTableClient jobs={jobs} />
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
}) {
  return (
    <div className="shadow-agent-card bg-agent-surface-low border-agent-outline-variant rounded-2xl border p-5">
      <div className="flex items-center justify-between">
        <p className="text-agent-on-surface-variant text-sm font-medium">
          {label}
        </p>
        <div className="bg-agent-surface-container text-agent-primary rounded-xl p-2">
          {icon}
        </div>
      </div>
      <p className="text-agent-on-surface mt-3 text-3xl font-bold">{value}</p>
    </div>
  );
}
