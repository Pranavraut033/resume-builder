"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { createLogger } from "@/lib/logger";
import {
  getMcpTunnelStatus,
  newMcpTunnelLink,
  startMcpTunnel,
  stopMcpTunnel,
} from "@/lib/mcpServer";
import { useMcpServerStore } from "@/store/mcpServerStore";

const logger = createLogger("McpHelpers");

export function CopyCodeBlock({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const { pushToast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      logger.error("Error copying command", { err });
      pushToast({ title: "Couldn't copy to clipboard", variant: "error" });
    }
  };

  return (
    <div className="flex items-center gap-2">
      {/* min-w-0 matters here: flex-1 alone leaves min-width: auto, so a
          long unbreakable command (an absolute path or two) can't shrink
          below its own content width and pushes the whole page wide —
          overflow-x-auto below never gets the chance to kick in. */}
      <pre className="bg-agent-surface text-agent-on-surface min-w-0 flex-1 overflow-x-auto rounded-lg p-3 text-xs">
        <code className="break-all">{code}</code>
      </pre>
      <Button variant="secondary" size="sm" onClick={handleCopy}>
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

interface ConnectProps {
  appName: string;
  connect: () => Promise<unknown>;
}

/** Adds Udaan to one app's settings and remembers it. */
export function useConnectApp({ appName, connect }: ConnectProps) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const { pushToast } = useToast();
  const wasConnected = useMcpServerStore((s) =>
    s.connectedApps.includes(appName)
  );
  const markConnected = useMcpServerStore((s) => s.markConnected);
  const onClick = async () => {
    setState("busy");
    try {
      await connect();
      markConnected(appName);
      setState("done");
    } catch (err) {
      logger.error(`Connecting ${appName} failed`, { err });
      setState("idle");
      pushToast({
        title: `Couldn't connect ${appName}`,
        description: String(err),
        variant: "error",
      });
    }
  };
  return { state, wasConnected, onClick };
}

/** The private link a chat in the browser reaches this app through. */
export function useClaudeLink() {
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { pushToast } = useToast();

  useEffect(() => {
    let cancelled = false;
    getMcpTunnelStatus()
      .then((url) => {
        if (!cancelled) setLink(url);
      })
      .catch(() => {
        // Not in the desktop app: the Start button reports why on click.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    try {
      setLink(await action());
    } catch (err) {
      logger.error("private link tunnel failed", { err });
      pushToast({
        title: "Couldn't change the private link",
        description: String(err),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };
  const start = () => run(startMcpTunnel);
  const stop = () => run(() => stopMcpTunnel().then(() => null));
  const renew = () =>
    run(async () => {
      await newMcpTunnelLink();
      return startMcpTunnel();
    });
  return { link, busy, start, stop, renew };
}
