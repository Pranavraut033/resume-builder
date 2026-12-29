"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { removeSample, useSampleRef } from "@/lib/sample/runSampleJob";
import { useSetupStore } from "@/store/setupStore";

/**
 * Slim "this is sample data" strip. On the dashboard it shows whenever a
 * sample exists; pass `jobId` on a job page to show it for the sample job only.
 */
export default function SampleBanner({
  jobId,
  compact,
  offerSetup,
}: {
  jobId?: number;
  /** One short pill for a crowded toolbar instead of a full-width strip. */
  compact?: boolean;
  /** Offer the first-run steps: nothing of the user's own exists yet. */
  offerSetup?: boolean;
}) {
  const sample = useSampleRef();
  const router = useRouter();
  const setSetupOpen = useSetupStore((s) => s.setOpen);
  const { pushToast } = useToast();
  const [removing, setRemoving] = useState(false);

  if (!sample || (jobId !== undefined && sample.jobId !== jobId)) return null;

  const onRemove = async () => {
    setRemoving(true);
    try {
      if (await removeSample()) {
        pushToast({
          title: "Sample job removed, profile kept",
          description:
            "The sample profile was edited or used for another job. You can delete it on the Profile page.",
        });
      }
      router.push("/");
    } catch {
      setRemoving(false);
      pushToast({ title: "Could not remove the sample", variant: "error" });
    }
  };

  if (compact) {
    return (
      <Button
        variant="secondary"
        size="sm"
        onClick={onRemove}
        disabled={removing}
        title="This job and its profile are sample data"
        className="hidden shrink-0 whitespace-nowrap xl:inline-flex"
      >
        Sample · Remove
      </Button>
    );
  }

  return (
    <div className="bg-agent-primary-fixed text-agent-on-primary-fixed flex shrink-0 items-center justify-between gap-3 rounded-xl px-4 py-1.5 text-sm">
      <span>This is sample data.</span>
      <span className="flex flex-wrap gap-2">
        {offerSetup && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSetupOpen(true)}
          >
            Use my own resume
          </Button>
        )}
        <Button
          variant="secondary"
          size="sm"
          onClick={onRemove}
          disabled={removing}
        >
          Remove sample
        </Button>
      </span>
    </div>
  );
}
