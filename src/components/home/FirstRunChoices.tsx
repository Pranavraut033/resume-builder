"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { runSampleJob } from "@/lib/sample/runSampleJob";

const SAMPLE_STEPS = [
  "Read the job",
  "Tailor the resume",
  "Write the cover letter",
  "Check it",
];
const STEP_MS = 500;

const CARD =
  "border-agent-outline-variant bg-agent-surface-lowest hover:border-agent-primary block rounded-xl border p-4 text-left transition-colors";

export default function FirstRunChoices() {
  const router = useRouter();
  const { pushToast } = useToast();
  const [step, setStep] = useState<number | null>(null);

  const trySample = async () => {
    setStep(0);
    // Four steps over about two seconds; nothing here waits on the real work.
    const timers = SAMPLE_STEPS.map((_, i) =>
      setTimeout(() => setStep(i), i * STEP_MS)
    );
    try {
      const [jobId] = await Promise.all([
        runSampleJob(),
        new Promise((resolve) =>
          setTimeout(resolve, SAMPLE_STEPS.length * STEP_MS)
        ),
      ]);
      router.push(`/job/${jobId}`);
    } catch {
      timers.forEach(clearTimeout);
      setStep(null);
      pushToast({ title: "Could not create the sample", variant: "error" });
    }
  };

  if (step !== null) {
    return (
      <ol className="mx-auto max-w-sm space-y-2 text-left" aria-live="polite">
        {SAMPLE_STEPS.map((label, i) => (
          <li
            key={label}
            className={
              i <= step
                ? "text-agent-on-surface text-sm font-medium"
                : "text-agent-on-surface-variant text-sm"
            }
          >
            {i < step ? "✓" : i === step ? "…" : "·"} {label}
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-3">
      <h2 className="text-agent-on-surface text-lg font-semibold">
        How do you want to start?
      </h2>
      <Button
        size="lg"
        onClick={trySample}
        className="h-auto w-full flex-col items-start gap-1 rounded-xl text-left"
      >
        <span className="text-base font-semibold">Try a sample</span>
        <span className="text-sm font-normal opacity-90">
          See a finished resume and cover letter for a sample job. No AI, no
          setup.
        </span>
      </Button>
      <Link href="/settings#assistant" className={CARD}>
        <span className="text-agent-on-surface block text-sm font-semibold">
          Connect your assistant
        </span>
        <span className="text-agent-on-surface-variant block text-sm">
          Let Claude, Codex or ChatGPT write with your real data.
        </span>
      </Link>
      <Link href="/profile" className={CARD}>
        <span className="text-agent-on-surface block text-sm font-semibold">
          Set up myself
        </span>
        <span className="text-agent-on-surface-variant block text-sm">
          Type or import your details.
        </span>
      </Link>
    </div>
  );
}
