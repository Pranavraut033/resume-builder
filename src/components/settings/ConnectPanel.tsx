"use client";

import { ReactNode, useEffect, useRef, useState } from "react";

import {
  AgentScreen,
  BrowserScreen,
  ChatPicture,
  CHATS,
  ConnectScreen,
  connectTitle,
} from "@/components/home/SetupConnect";
import { Button, SettingsRow, SurfacePanel } from "@/components/ui";
import { BrowserChat } from "@/store/setupStore";

import { useClaudeLink } from "./McpHelpers";

type View = "connect" | "browser" | "agent" | "next";

/**
 * The connect screens of the first-run setup, for use at any time. Its own
 * state, not the setup store: a setup under way must not change from here.
 */
export function ConnectPanel() {
  const [view, setView] = useState<View>("connect");
  const [chat, setChat] = useState<BrowserChat | null>(null);
  /** What to do in the assistant after connecting it. */
  const [firstStep, setFirstStep] = useState<ReactNode>(null);

  // The button that led here is gone; keep keyboard focus in the panel.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body && view !== "connect")
      ref.current?.focus();
  }, [view, chat]);

  const done = (step: ReactNode) => {
    setFirstStep(step);
    setView("next");
  };
  const back = () => {
    if (view === "browser" && chat) setChat(null);
    else setView("connect");
  };

  return (
    <>
      <SurfacePanel divided>
        <div ref={ref} tabIndex={-1} className="space-y-4 focus:outline-none">
          <h2 className="text-agent-on-surface text-lg font-semibold">
            {view === "next" ? "One more step" : connectTitle(view, chat)}
          </h2>
          {view === "connect" && (
            <ConnectScreen
              onConnected={(appName) =>
                done(`Quit ${appName} completely and open it again.`)
              }
              onBrowser={() => {
                setChat(null);
                setView("browser");
              }}
              onAgent={() => setView("agent")}
            />
          )}
          {view === "browser" && (
            <div className="@container">
              <div className="grid gap-6 @xl:auto-cols-fr @xl:grid-flow-col">
                <div className="space-y-4">
                  <BrowserScreen
                    chat={chat}
                    setChat={setChat}
                    onAdded={() => done(CHATS[chat ?? "other"].turnOn)}
                  />
                </div>
                <ChatPicture chat={chat} />
              </div>
            </div>
          )}
          {view === "agent" && (
            <AgentScreen
              onInstalled={() => done("Start a new session in your agent.")}
            />
          )}
          {view === "next" ? (
            <>
              <ol className="text-agent-on-surface list-decimal space-y-2 pl-5 text-sm">
                <li>{firstStep}</li>
                <li>
                  Send it a link to a job and say: &quot;Use Udaan to tailor my
                  resume to this job.&quot;
                </li>
              </ol>
              <Button onClick={() => setView("connect")}>Done</Button>
            </>
          ) : (
            view !== "connect" && (
              <button
                type="button"
                onClick={back}
                className="text-agent-primary focus-visible:ring-agent-primary block rounded text-xs underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2"
              >
                Back
              </button>
            )
          )}
        </div>
      </SurfacePanel>
      {/* Not beside BrowserScreen: each keeps its own copy of the link. */}
      {view === "connect" && <PrivateLinkRow />}
    </>
  );
}

/** Shown only while the link is on. */
function PrivateLinkRow() {
  const { link, busy, stop, renew } = useClaudeLink();
  if (!link) return null;
  return (
    <SurfacePanel divided>
      <SettingsRow
        label="Your private link is on"
        description="It works while Udaan is open. Anyone who has it can read and change your resumes. A restart or a new link means adding Udaan to your chat again."
        control={
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={renew}
              disabled={busy}
            >
              Make a new link
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={stop}
              disabled={busy}
            >
              Turn off
            </Button>
          </div>
        }
      />
    </SurfacePanel>
  );
}
