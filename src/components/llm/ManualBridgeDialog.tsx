"use client";

import { useState } from "react";

import { Button } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { openExternalUrl } from "@/lib/externalLink";
import {
  type ManualBridgeRequest,
  useManualBridgeStore,
} from "@/store/manualBridgeStore";

const CHAT_SITES = [
  ["ChatGPT", "https://chatgpt.com/"],
  ["Claude", "https://claude.ai/new"],
  ["Gemini", "https://gemini.google.com/app"],
] as const;

/**
 * Copy-paste mode's only UI: shows the pending prompt from the manual
 * provider, takes the chat's answer back. Mounted once in AppShell.
 */
export function ManualBridgeDialog() {
  const pending = useManualBridgeStore((s) => s.queue[0] ?? null);
  const waiting = useManualBridgeStore((s) => s.queue.length - 1);
  if (!pending) return null;
  // Keyed per request so the paste box resets (or prefills a retry).
  return <BridgeModal key={pending.id} pending={pending} waiting={waiting} />;
}

function BridgeModal({
  pending,
  waiting,
}: {
  pending: ManualBridgeRequest;
  waiting: number;
}) {
  const [answer, setAnswer] = useState(pending.previousAnswer ?? "");
  const [copied, setCopied] = useState(false);
  const { pushToast } = useToast();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pending.prompt);
      setCopied(true);
    } catch {
      pushToast({ title: "Couldn't copy to clipboard", variant: "error" });
    }
  };

  const submit = () => {
    if (answer.trim()) pending.resolve(answer);
  };

  return (
    <Modal
      isOpen
      title={
        waiting > 0
          ? `${pending.title} (${waiting} more after this)`
          : pending.title
      }
      onClose={() => pending.reject(new Error("Cancelled"))}
      primaryAction={submit}
      primaryActionLabel="Use this answer"
      size="lg"
    >
      <ol className="text-agent-on-surface-variant space-y-4 text-sm">
        <li className="space-y-2">
          <p>
            <strong className="text-agent-on-surface">1.</strong> Copy the
            prompt.
          </p>
          <Button onClick={copy}>{copied ? "Copied ✓" : "Copy prompt"}</Button>
        </li>
        <li className="space-y-2">
          <p>
            <strong className="text-agent-on-surface">2.</strong> Paste it into
            a new chat in the AI app you already use:
          </p>
          <div className="flex flex-wrap gap-2">
            {CHAT_SITES.map(([name, url]) => (
              <Button
                key={name}
                variant="secondary"
                size="sm"
                onClick={() => openExternalUrl(url)}
              >
                Open {name}
              </Button>
            ))}
          </div>
        </li>
        <li className="space-y-2">
          <p>
            <strong className="text-agent-on-surface">3.</strong> Copy its whole
            reply and paste it here.
          </p>
          {pending.error && (
            <p className="text-agent-error text-sm">
              {pending.error}. Fix it here, or ask the chat to &quot;reply with
              only the JSON&quot; and paste again.
            </p>
          )}
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={8}
            placeholder="Paste the answer here"
            className="bg-agent-surface-container text-agent-on-surface border-agent-outline-variant w-full rounded-lg border p-3 font-mono text-xs"
          />
        </li>
      </ol>
    </Modal>
  );
}
