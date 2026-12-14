"use client";

import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";

import {
  BackButton,
  Button,
  PageHeader,
  PageSection,
  SurfacePanel,
} from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { MANUAL_MODEL } from "@/lib/llm/providers/manualProvider";
import { createLogger } from "@/lib/logger";
import {
  connectClaudeDesktop,
  connectCodex,
  getMcpStdioCommand,
  McpStdioCommand,
} from "@/lib/mcpServer";
import { useModelStore } from "@/store/modelStore";
import { ProviderType } from "@/types/llm";

const logger = createLogger("SettingsMcpPage");

const LIST_COMMAND = "claude mcp list";
const REMOVE_COMMAND = "claude mcp remove resume-builder";
const DEV_ADD_COMMAND =
  "claude mcp add resume-builder --scope local -- npm run mcp";
const TUNNEL_COMMAND = "cloudflared tunnel --url http://127.0.0.1:39217";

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
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <SurfacePanel stack>
      <p className="text-agent-on-surface text-base font-semibold">{title}</p>
      <p className="text-agent-on-surface-variant text-sm leading-relaxed">
        {description}
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </SurfacePanel>
  );
}

export default function SettingsMcpPage() {
  const [stdioCommand, setStdioCommand] = useState<McpStdioCommand | null>(
    null
  );
  const [loaded, setLoaded] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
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
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <ChoiceCard
              title="I have the Claude app or Codex"
              description="Best experience. The app does the work by itself: you just chat. Codex works with a ChatGPT Plus/Pro plan."
            >
              <ConnectButton
                appName="Claude Desktop"
                connect={connectClaudeDesktop}
              />
              <ConnectButton appName="Codex" connect={connectCodex} />
            </ChoiceCard>
            <ChoiceCard
              title="I use ChatGPT, Claude or Gemini in a browser"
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

        <PageSection title="Advanced">
          <SurfacePanel stack>
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="text-agent-primary text-left text-sm underline"
            >
              {advancedOpen ? "Hide" : "Show"} using this with claude.ai
              (browser)
            </button>
            {advancedOpen && (
              <div className="space-y-3">
                <p className="text-agent-on-surface-variant text-sm leading-relaxed">
                  The steps above connect apps running on your own computer.
                  claude.ai in a browser can&apos;t reach a server on your
                  machine at all — its custom connectors are fetched by
                  Anthropic&apos;s servers, not by your browser, so there is no
                  setting here that changes that.
                </p>
                <p className="text-agent-on-surface-variant text-sm leading-relaxed">
                  The only way around it is to expose your local server to the
                  internet with a tunneling tool, for example:
                </p>
                <CopyCodeBlock code={TUNNEL_COMMAND} />
                <p className="text-agent-error text-sm font-medium">
                  Do this only if you understand the risk: the tunnel URL gives
                  anyone who has it full read/write access to your resume data,
                  with no password. Turn the tunnel off as soon as you&apos;re
                  done, and prefer a desktop or CLI assistant instead whenever
                  you can.
                </p>
              </div>
            )}
          </SurfacePanel>
        </PageSection>
      </div>
    </div>
  );
}
