"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import {
  getShareContact,
  setShareContact as saveShareContact,
} from "@/actions/mcpPrivacy";
import { clearSetup, getSetupState } from "@/actions/setup";
import { SETUP_QUERY } from "@/components/home/SetupSteps";
import { Button, SettingsRow, SurfacePanel, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { openExternalUrl } from "@/lib/externalLink";
import { isTauriContext } from "@/lib/keyStorage";
import { createLogger } from "@/lib/logger";
import {
  connectClaudeDesktop,
  connectCodex,
  getMcpServerStatus,
  getMcpStdioCommand,
  MCP_SERVER_PORT,
  McpStdioCommand,
  startMcpServer,
  stopMcpServer,
} from "@/lib/mcpServer";
import { useMcpServerStore } from "@/store/mcpServerStore";
import { useSetupStore } from "@/store/setupStore";

import { McpActivityPanel } from "./McpActivityPanel";
import {
  ChoiceCard,
  ClaudeWebTunnel,
  ConnectButton,
  CopyCodeBlock,
  Step,
} from "./McpHelpers";

const logger = createLogger("AssistantSection");

const PLUGIN_INSTALL_COMMANDS = `/plugin marketplace add Pranavraut033/udaan-plugin
/plugin install udaan@udaan`;
const LIST_COMMAND = "claude mcp list";
const REMOVE_COMMAND = "claude mcp remove resume-builder";
const DEV_ADD_COMMAND =
  "claude mcp add resume-builder --scope local -- npm run mcp";

function quoteArg(value: string): string {
  return `"${value.replace(/"/g, '\\"')}"`;
}

export function AssistantSection() {
  const { pushToast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { enabled: mcpEnabled, setEnabled: setMcpEnabled } =
    useMcpServerStore();
  const [mcpRunning, setMcpRunning] = useState(false);
  const [mcpPending, setMcpPending] = useState(false);
  const [shareContact, setShareContactState] = useState(false);
  const [stdioCommand, setStdioCommand] = useState<McpStdioCommand | null>(
    null
  );

  useEffect(() => {
    if (!isTauriContext()) return;
    let cancelled = false;
    getMcpServerStatus()
      .then((running) => {
        if (!cancelled) setMcpRunning(running);
      })
      .catch((err) => {
        logger.error("Error checking MCP server status", { err });
      });
    // Rejects in dev (nothing bundled under `resources/next/mcp/` outside a
    // release build) — stdioCommand just stays null, and the snippets below
    // fall back to the repo-clone / `npm run mcp` instructions.
    getMcpStdioCommand()
      .then((command) => {
        if (!cancelled) setStdioCommand(command);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    getShareContact()
      .then(setShareContactState)
      .catch((err) => logger.error("Error reading share setting", { err }));
  }, []);

  const handleShareContact = async (next: boolean) => {
    setShareContactState(next);
    try {
      await saveShareContact(next);
    } catch (err) {
      logger.error("Error saving share setting", { err });
      setShareContactState(!next);
      pushToast({
        title: "Couldn't save this setting",
        description: "Please try again.",
        variant: "error",
      });
    }
  };

  const replayIntro = async () => {
    try {
      // A finished setup would show its result instead; one under way stays.
      if ((await getSetupState()).jobId !== null) await clearSetup();
      await queryClient.fetchQuery(SETUP_QUERY);
      useSetupStore.getState().setAt("intro");
      useSetupStore.getState().setOpen(true);
      router.push("/");
    } catch (err) {
      logger.error("Error replaying the introduction", { err });
      pushToast({
        title: "Couldn't open the introduction",
        variant: "error",
      });
    }
  };

  const handleMcpToggle = async (next: boolean) => {
    setMcpPending(true);
    try {
      if (next) {
        await startMcpServer();
        setMcpRunning(true);
        setMcpEnabled(true);
      } else {
        await stopMcpServer();
        setMcpRunning(false);
        setMcpEnabled(false);
      }
    } catch (err) {
      logger.error("Error toggling MCP server", { err });
      pushToast({
        title: next ? "Couldn't start MCP server" : "Couldn't stop MCP server",
        description:
          err instanceof Error
            ? err.message
            : "Please try again, and check $APPDATA/logs/mcp.log for details.",
        variant: "error",
      });
    } finally {
      setMcpPending(false);
    }
  };

  // Points at THIS install's own bundled Node + stdio.js when available
  // (built app) — no repo clone or system Node needed. Falls back to the
  // dev workflow (this repo checked out, `npm run mcp`) only when running
  // under `tauri dev`, where nothing is bundled yet.
  const configSnippet = JSON.stringify(
    {
      mcpServers: {
        "resume-builder": stdioCommand
          ? {
              command: stdioCommand.nodePath,
              args: [stdioCommand.stdioPath],
              env: { DATABASE_URL: stdioCommand.databaseUrl },
            }
          : {
              command: "npm",
              args: ["run", "mcp"],
              cwd: "<path to your resume-builder repo checkout>",
            },
      },
    },
    null,
    2
  );

  const addCommand = stdioCommand
    ? `claude mcp add resume-builder --scope user --env ${quoteArg(`DATABASE_URL=${stdioCommand.databaseUrl}`)} -- ${quoteArg(stdioCommand.nodePath)} ${quoteArg(stdioCommand.stdioPath)}`
    : DEV_ADD_COMMAND;

  return (
    <div id="assistant" className="scroll-mt-6 space-y-4">
      <p className="text-agent-on-surface-variant text-sm">
        Your own AI assistant (Claude, Codex, ChatGPT) does the writing. Udaan
        keeps your data, checks it and makes the PDF.
      </p>

      <SurfacePanel divided>
        <ChoiceCard
          title="The Claude app or Codex"
          recommended
          description="Best experience: you just chat. Claude plan → the free Claude app. ChatGPT Plus or Pro → Codex."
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
          title="A chat in your browser"
          description="For any chat that can add an MCP server by its address, such as claude.ai, also on the free plan. Udaan makes a private link that works while this app is open."
        >
          <ClaudeWebTunnel />
        </ChoiceCard>
        <ChoiceCard
          title="Claude Code plugin"
          description="Run these in Claude Code or Cowork. Works while this app is closed, once it has been launched."
        >
          <div className="w-full">
            <CopyCodeBlock code={PLUGIN_INSTALL_COMMANDS} />
          </div>
        </ChoiceCard>
      </SurfacePanel>

      <SurfacePanel divided>
        <SettingsRow
          label="Introduction"
          description="The first-run screens: see an example, connect your assistant and make a resume for one job. Your profile and jobs stay as they are."
          control={
            <Button size="sm" variant="secondary" onClick={replayIntro}>
              Play again
            </Button>
          }
        />
        <SettingsRow
          label="Share contact details with your assistant"
          description="Off: it sees placeholders for email, phone, address, date of birth, nationality, work permit and photo. In the resume text you add during setup, Udaan hides only the email and phone numbers it finds. PDFs always keep the real details."
          control={
            <Toggle
              checked={shareContact}
              onChange={handleShareContact}
              label="Share contact details with your assistant"
            />
          }
        />

        {/* MCP Server — desktop-only, spawns/kills the bundled MCP server */}
        {isTauriContext() && (
          <div className="space-y-3">
            <SettingsRow
              label="MCP server"
              description="Lets an assistant you already use drive Udaan with your own subscription. Off by default."
              control={
                <Toggle
                  checked={mcpRunning}
                  onChange={(checked) => handleMcpToggle(checked)}
                  disabled={mcpPending}
                  label="MCP Server"
                />
              }
            />

            {/* mcpEnabled (persisted intent) vs. mcpRunning (live process
                state) can disagree if autostart failed on launch — an
                update that stranded a port, a slow cold start, etc. Make
                that distinct from "the user turned it off", which looks
                identical if the toggle only reflects mcpRunning. */}
            {mcpEnabled && !mcpRunning && !mcpPending && (
              <div className="flex items-center justify-between gap-3">
                <p className="text-agent-error text-xs">
                  Turned on but not running, likely a startup failure. See{" "}
                  <code className="font-mono">$APPDATA/logs/mcp.log</code>.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleMcpToggle(true)}
                >
                  Retry
                </Button>
              </div>
            )}

            {mcpRunning && (
              <div className="space-y-2">
                <p className="text-agent-on-surface-variant text-xs">
                  Running on{" "}
                  <code className="text-agent-primary font-mono">
                    http://127.0.0.1:{MCP_SERVER_PORT}
                  </code>
                  . Config snippet for Cursor, VS Code, Gemini CLI and others
                  {stdioCommand
                    ? " (uses this install's bundled Node):"
                    : " (dev build: uses the repo checkout):"}
                </p>
                <CopyCodeBlock code={configSnippet} />
              </div>
            )}
          </div>
        )}

        <McpActivityPanel />

        <details>
          <summary className="text-agent-on-surface cursor-pointer text-sm font-semibold">
            Manual setup and troubleshooting
          </summary>
          <div className="mt-3 space-y-4">
            <Step number={1} title="Check whether you need this">
              <p className="text-agent-on-surface-variant text-sm">
                The Connect buttons and the plugin above already do it for you.
                These steps are for assistants set up by hand. Only assistants
                that connect to a web address need the MCP server switch.
              </p>
            </Step>
            <Step number={2} title="Register it with your assistant">
              <p className="text-agent-on-surface-variant text-sm">
                {stdioCommand
                  ? "If your assistant uses the claude CLI, run this once from a terminal — it points at this install's own bundled files, so nothing else needs to be installed:"
                  : "No bundled entrypoint found (expected only in a dev build). Run this once from a terminal, inside the resume-builder folder you cloned:"}
              </p>
              <CopyCodeBlock code={addCommand} />
              <p className="text-agent-on-surface-variant text-xs">
                {stdioCommand
                  ? "This registers it for every project on this machine. Swap --scope user for --scope local to limit it to one folder."
                  : "This registers the server for sessions started from this folder."}
              </p>
            </Step>
            <Step number={3} title="Confirm it worked">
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
            <p className="text-agent-on-surface-variant text-sm">
              <strong className="text-agent-on-surface">
                Your assistant can&apos;t find the tools —
              </strong>{" "}
              quit it completely and open it again, because it only looks for
              Udaan when it starts.{" "}
              {!stdioCommand &&
                "In a dev build, also confirm you registered from inside the resume-builder folder — the fallback command relies on that folder's own npm run mcp script."}{" "}
              To start over, remove the registration and re-add it:
            </p>
            <CopyCodeBlock code={REMOVE_COMMAND} />
          </div>
        </details>
      </SurfacePanel>
    </div>
  );
}
