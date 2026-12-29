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
import { IS_APPSTORE } from "@/lib/distribution";
import { isTauriContext } from "@/lib/keyStorage";
import { createLogger } from "@/lib/logger";
import {
  getMcpServerStatus,
  getMcpStdioCommand,
  MCP_SERVER_PORT,
  MCP_SERVER_URL,
  McpStdioCommand,
  startMcpServer,
  stopMcpServer,
} from "@/lib/mcpServer";
import { useMcpServerStore } from "@/store/mcpServerStore";
import { useSetupStore } from "@/store/setupStore";

import { ConnectPanel } from "./ConnectPanel";
import { McpActivityPanel } from "./McpActivityPanel";
import { CopyCodeBlock } from "./McpHelpers";

const logger = createLogger("AssistantSection");

const PLUGIN_INSTALL_COMMANDS = `/plugin marketplace add Pranavraut033/udaan-plugin
/plugin install udaan@udaan`;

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
        udaan: stdioCommand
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

  return (
    <div id="assistant" className="scroll-mt-6 space-y-4">
      <p className="text-agent-on-surface-variant text-sm">
        Your own AI assistant (Claude, Codex, ChatGPT) does the writing. Udaan
        keeps your data, checks it and makes the PDF.
      </p>

      <ConnectPanel />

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
              description={
                IS_APPSTORE
                  ? "Agents on this computer connect to it. Off by default."
                  : "Only for an agent on this computer that connects to a web address. The ways above don't need it. Off by default."
              }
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
              <p className="text-agent-on-surface-variant text-xs">
                Running on{" "}
                <code className="text-agent-primary font-mono">
                  http://127.0.0.1:{MCP_SERVER_PORT}
                </code>
              </p>
            )}
          </div>
        )}

        <McpActivityPanel />

        <details>
          <summary className="text-agent-on-surface cursor-pointer text-sm font-semibold">
            Set it up by hand
          </summary>
          <div className="text-agent-on-surface-variant mt-3 space-y-5 text-sm">
            {IS_APPSTORE ? (
              <div className="space-y-2">
                <p>
                  Turn the MCP server on above, then add this address to your
                  agent&apos;s MCP settings:
                </p>
                <CopyCodeBlock code={MCP_SERVER_URL} />
                <p>In Claude Code:</p>
                <CopyCodeBlock
                  code={`claude mcp add --transport http udaan ${MCP_SERVER_URL}`}
                />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <p>
                    <strong className="text-agent-on-surface">
                      Claude Code.
                    </strong>{" "}
                    Run these two there. They add Udaan to Claude Code&apos;s
                    config:
                  </p>
                  <CopyCodeBlock code={PLUGIN_INSTALL_COMMANDS} />
                </div>
                <div className="space-y-2">
                  <p>
                    <strong className="text-agent-on-surface">
                      Any other agent on this computer.
                    </strong>{" "}
                    Add this to its MCP settings
                    {stdioCommand
                      ? ":"
                      : " (a dev build has no bundled server, so this runs it from the repo):"}
                  </p>
                  <CopyCodeBlock code={configSnippet} />
                </div>
              </>
            )}
            <p>
              <strong className="text-agent-on-surface">
                It can&apos;t find Udaan?
              </strong>{" "}
              Quit the assistant completely and open it again. Most look for new
              tools only when they start.
            </p>
          </div>
        </details>
      </SurfacePanel>
    </div>
  );
}
