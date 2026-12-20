"use client";

import { useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

const KEY = "udaan.baseProfileIntroSeen";

/** One-time note on what the profile page is. Dismissal lives in localStorage. */
export function BaseProfileIntro() {
  // Server snapshot "1" = hidden, so SSR and first paint match.
  const seen = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(KEY),
    () => "1"
  );
  const [dismissed, setDismissed] = useState(false);
  if (seen || dismissed) return null;

  return (
    <div className="bg-agent-primary-container text-agent-on-primary-container flex items-start gap-3 rounded-2xl px-4 py-3">
      <Icon name="layers" size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <p className="font-semibold">This is your base profile</p>
        <p>
          Put everything here: every job, project and skill. It is your pool.
          For each job, Udaan drafts a resume that takes only what fits, using
          your resume preferences on the right.
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          localStorage.setItem(KEY, "1");
          setDismissed(true);
        }}
      >
        Got it
      </Button>
    </div>
  );
}
