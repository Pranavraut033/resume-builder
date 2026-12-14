"use client";

import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";

import {
  BackButton,
  Badge,
  Button,
  PageHeader,
  PageSection,
  SurfacePanel,
} from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { openExternalUrl } from "@/lib/externalLink";
import { MANUAL_MODEL } from "@/lib/llm/providers/manualProvider";
import { createLogger } from "@/lib/logger";
import {
  connectClaudeDesktop,
  connectCodex,
  getMcpStdioCommand,
  getMcpTunnelStatus,
  McpStdioCommand,
  newMcpTunnelLink,
  startMcpTunnel,
  stopMcpTunnel,
} from "@/lib/mcpServer";
import { useModelStore } from "@/store/modelStore";
import { ProviderType } from "@/types/llm";

const logger = createLogger("SettingsMcpPage");

const LIST_COMMAND = "claude mcp list";
const REMOVE_COMMAND = "claude mcp remove resume-builder";
const DEV_ADD_COMMAND =
  "claude mcp add resume-builder --scope local -- npm run mcp";

function quoteArg(value: string): string {
  return `"${value.replace(/"/g, '\\"')}"`;
}

function CopyCodeBlock({ code }: { code: string }) {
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
    <div className="flex items-center gap-3">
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

function Step({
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

function ConnectButton({
  appName,
  connect,
}: {
  appName: string;
  connect: () => Promise<unknown>;
}) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const { pushToast } = useToast();
  const onClick = async () => {
    setState("busy");
    try {
      await connect();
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
  return (
    <Button size="sm" onClick={onClick} disabled={state !== "idle"}>
      {state === "done"
        ? `Done. Restart ${appName}`
        : state === "busy"
          ? "Connecting…"
          : `Connect ${appName}`}
    </Button>
  );
}

function ChoiceCard({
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
    <SurfacePanel stack>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-agent-on-surface text-base font-semibold">{title}</p>
        {recommended && <Badge variant="success">Recommended</Badge>}
      </div>
      <p className="text-agent-on-surface-variant text-sm leading-relaxed">
        {description}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </SurfacePanel>
  );
}

function ClaudeWebTunnel() {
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
      logger.error("claude.ai tunnel failed", { err });
      pushToast({
        title: "Couldn't change the claude.ai link",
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

  if (!link) {
    return (
      <Button size="sm" onClick={start} disabled={busy}>
        {busy ? "Starting… (up to 30 s)" : "Get a claude.ai link"}
      </Button>
    );
  }
  return (
    <div className="w-full space-y-3">
      <CopyCodeBlock code={link} />
      <p className="text-agent-on-surface-variant text-sm leading-relaxed">
        In claude.ai open Customize → Connectors → + Add → Add custom connector,
        name it Udaan and paste this link. Then ask Claude to tailor your resume
        to a job. The link only works while Udaan is open and changes each time
        you start it, so you&apos;ll need to update the connector then.
      </p>
      <p className="text-agent-error text-sm font-medium">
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

export default function SettingsMcpPage() {
  const [stdioCommand, setStdioCommand] = useState<McpStdioCommand | null>(
    null
  );
  const [loaded, setLoaded] = useState(false);
  const { activeModelPair, setProviderModels, setSelectedModel } =
    useModelStore();
  const manualActive = activeModelPair?.[0] === ProviderType.MANUAL;
  const useCopyPaste = () => {
    setProviderModels(ProviderType.MANUAL, [MANUAL_MODEL]);
    setSelectedModel(ProviderType.MANUAL, MANUAL_MODEL);
  };

  useEffect(() => {
    let cancelled = false;
    getMcpStdioCommand()
      .then((command) => {
        if (!cancelled) setStdioCommand(command);
      })
      .catch(() => {
        // Expected in a dev build — nothing bundled under
        // resources/next/mcp/ outside a release build. Falls back to the
        // repo-checkout dev workflow below.
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const addCommand = stdioCommand
    ? `claude mcp add resume-builder --scope user --env ${quoteArg(`DATABASE_URL=${stdioCommand.databaseUrl}`)} -- ${quoteArg(stdioCommand.nodePath)} ${quoteArg(stdioCommand.stdioPath)}`
    : DEV_ADD_COMMAND;

  return (
    <div className="text-agent-on-surface min-h-full">
      <BackButton />
      <div className="mt-4">
        <PageHeader
          title="Connect your AI"
          description="Use the AI subscription you already pay for (ChatGPT, Claude or Gemini). No API key and no extra cost. Your resumes stay on this computer."
        />
      </div>

      <div className="space-y-8">
        <PageSection title="Pick how you use AI">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChoiceCard
              title="The Claude app or Codex"
              recommended
              description="Best experience: the app does the work by itself and you just chat, with nothing to keep running. Have a Claude plan? Get the free Claude app. Have ChatGPT Plus or Pro? Use Codex."
            >
              <ConnectButton
                appName="Claude Desktop"
                connect={connectClaudeDesktop}
              />
              <ConnectButton appName="Codex" connect={connectCodex} />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => openExternalUrl("https://claude.ai/download")}
              >
                Get the Claude app
              </Button>
            </ChoiceCard>
            <ChoiceCard
              title="claude.ai in your browser"
              description="Works on any Claude plan, including Free (one custom connector). Udaan opens a private link that claude.ai can reach while this app is open. If your ChatGPT plan lets you add a custom MCP server, the same link works there."
            >
              <ClaudeWebTunnel />
            </ChoiceCard>
            <ChoiceCard
              title="Any chat app, by copy and paste"
              description="Works with any plan, even free ones. Udaan shows you a prompt to copy into your chat, then you paste the answer back."
            >
              <Button
                size="sm"
                variant={manualActive ? "secondary" : "primary"}
                onClick={useCopyPaste}
                disabled={manualActive}
              >
                {manualActive ? "Copy-paste mode is on" : "Use copy-paste mode"}
              </Button>
            </ChoiceCard>
            <ChoiceCard
              title="I have an API key"
              description="Pay per use with OpenAI, Anthropic, Gemini, OpenRouter and others, or run a free local model with Ollama."
            >
              <Link href="/settings">
                <Button size="sm" variant="secondary">
                  Add a key in Settings
                </Button>
              </Link>
            </ChoiceCard>
          </div>
        </PageSection>

        {stdioCommand && (
          <PageSection title="Other AI apps (Cursor, VS Code, Gemini CLI…)">
            <SurfacePanel stack>
              <p className="text-agent-on-surface-variant text-sm">
                Add this to the app&apos;s MCP config file:
              </p>
              <CopyCodeBlock
                code={JSON.stringify(
                  {
                    mcpServers: {
                      udaan: {
                        command: stdioCommand.nodePath,
                        args: [stdioCommand.stdioPath],
                        env: { DATABASE_URL: stdioCommand.databaseUrl },
                      },
                    },
                  },
                  null,
                  2
                )}
              />
            </SurfacePanel>
          </PageSection>
        )}

        <PageSection title="Claude Code: install the plugin">
          <SurfacePanel>
            <p className="text-agent-on-surface-variant text-sm leading-relaxed">
              In Claude Code (or another plugin-aware host like Cowork), run:
            </p>
            <pre className="bg-agent-surface-container text-agent-on-surface mt-2 min-w-0 overflow-x-auto rounded-lg p-3 text-xs">
              <code>
                {`/plugin marketplace add Pranavraut033/udaan-plugin
/plugin install udaan@udaan`}
              </code>
            </pre>
            <p className="text-agent-on-surface-variant mt-2 text-sm leading-relaxed">
              Nothing to download. The plugin starts this app&apos;s own server,
              so it works even while the app is closed — it just needs to have
              been opened once.
            </p>
          </SurfacePanel>
        </PageSection>

        <PageSection title="Manual setup">
          <SurfacePanel stack>
            <Step number={1} title="Turn on the MCP server in Settings">
              <p className="text-agent-on-surface-variant text-sm">
                Your AI assistant connects to the same local server that toggle
                starts.
              </p>
            </Step>

            <Step number={2} title="Register it with your assistant">
              {loaded && (
                <p className="text-agent-on-surface-variant text-sm">
                  {stdioCommand
                    ? "If your assistant uses the claude CLI, run this once from a terminal — it points at this install's own bundled files, so nothing else needs to be installed:"
                    : "No bundled entrypoint found (expected only in a dev build). Run this once from a terminal, inside the resume-builder folder you cloned:"}
                </p>
              )}
              <CopyCodeBlock code={addCommand} />
              <p className="text-agent-on-surface-variant text-xs">
                {stdioCommand
                  ? "This registers it for every project on this machine. Swap --scope user for --scope local to limit it to one folder."
                  : "This registers the server for sessions started from this folder."}{" "}
                Other assistants usually take the same information as a config
                file instead — expand the server toggle in Settings for that
                format.
              </p>
            </Step>

            <Step number={3} title="Confirm it worked">
              <p className="text-agent-on-surface-variant text-sm">
                If your assistant uses the claude CLI:
              </p>
              <CopyCodeBlock code={LIST_COMMAND} />
              <p className="text-agent-on-surface-variant text-xs">
                Or ask your assistant to list its available tools — it should
                mention resume or job-related ones.
              </p>
            </Step>

            <Step number={4} title="Try it">
              <p className="text-agent-on-surface-variant text-sm">
                Start a session with your assistant and paste a job posting,
                e.g. &quot;Add this job and tailor my resume to it: &lt;paste
                job description&gt;&quot;. It will take it from there.
              </p>
            </Step>
          </SurfacePanel>
        </PageSection>

        <PageSection title="Troubleshooting">
          <SurfacePanel stack>
            <p className="text-agent-on-surface-variant text-sm">
              <strong className="text-agent-on-surface">
                Your assistant can&apos;t find the tools —
              </strong>{" "}
              check the MCP Server toggle is still on in Settings.{" "}
              {!stdioCommand &&
                "In a dev build, also confirm you registered from inside the resume-builder folder — the fallback command relies on that folder's own npm run mcp script."}
            </p>
            <p className="text-agent-on-surface-variant text-sm">
              <strong className="text-agent-on-surface">Starting over —</strong>{" "}
              remove the registration and re-add it:
            </p>
            <CopyCodeBlock code={REMOVE_COMMAND} />
          </SurfacePanel>
        </PageSection>
      </div>
    </div>
  );
}
