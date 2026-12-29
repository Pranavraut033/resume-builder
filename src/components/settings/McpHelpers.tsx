"use client";

import { ReactNode, useEffect, useState } from "react";

import { Badge, Button, Icon } from "@/components/ui";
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

export function Step({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-4">
      <div className="bg-agent-primary/10 text-agent-primary flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
        {number}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-agent-on-surface text-sm font-semibold">{title}</p>
        {children}
      </div>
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

export function ConnectButton({ appName, connect }: ConnectProps) {
  const { state, wasConnected, onClick } = useConnectApp({ appName, connect });
  return (
    <Button
      size="sm"
      variant={wasConnected && state === "idle" ? "secondary" : "primary"}
      onClick={onClick}
      disabled={state !== "idle"}
      title={
        wasConnected && state === "idle"
          ? `Udaan is in ${appName}'s settings. Click to add it again`
          : undefined
      }
    >
      {state === "done" ? (
        `Added. Now quit and reopen ${appName}`
      ) : state === "busy" ? (
        "Connecting…"
      ) : wasConnected ? (
        <>
          <Icon name="check" size={14} />
          Added to {appName}
        </>
      ) : (
        `Connect ${appName}`
      )}
    </Button>
  );
}

export function ChoiceCard({
  title,
  description,
  recommended,
  children,
}: {
  title: string;
  description: string;
  recommended?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-agent-on-surface text-sm font-semibold">{title}</p>
        {recommended && <Badge variant="success">Recommended</Badge>}
      </div>
      <p className="text-agent-on-surface-variant text-xs">{description}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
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

export function ClaudeWebTunnel() {
  const { link, busy, start, stop, renew } = useClaudeLink();

  if (!link) {
    return (
      <Button size="sm" onClick={start} disabled={busy}>
        {busy ? "Starting… (up to 30 s)" : "Get a private link"}
      </Button>
    );
  }
  return (
    <div className="w-full space-y-2">
      <CopyCodeBlock code={link} />
      <p className="text-agent-on-surface-variant text-xs">
        Add this link in your chat as a custom MCP server or connector, name it
        Udaan and choose no sign-in. In claude.ai that is under Customize →
        Connectors → + Add. Then switch Udaan on in a new chat and ask for a
        resume for one job. The link only works while Udaan is open and changes
        each time you start it, so you&apos;ll need to update it there.
      </p>
      <p className="text-agent-error text-xs font-medium">
        Anyone with this link can read and change your resumes. Don&apos;t share
        it. Stop it when you&apos;re done, or make a new link if it leaked.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={stop} disabled={busy}>
          Stop
        </Button>
        <Button size="sm" variant="secondary" onClick={renew} disabled={busy}>
          Make a new link
        </Button>
      </div>
    </div>
  );
}
