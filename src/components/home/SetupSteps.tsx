"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { createProfile } from "@/actions/profile";
import { clearSetup, getSetupState, saveSetup } from "@/actions/setup";
import { Button, Icon, ModalTitle, Skeleton } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { setSelectedProfileId } from "@/hooks/useProfileSelection";
import { cn } from "@/lib/cn";
import { isTauriContext } from "@/lib/keyStorage";
import { stopMcpTunnel } from "@/lib/mcpServer";
import { runSampleJob } from "@/lib/sample/runSampleJob";
import { profileFromText } from "@/lib/setup/profileFromText";
import { ExampleJob } from "@/lib/setup/resumeStrips";
import {
  doneStages,
  SETUP_MESSAGE,
  SETUP_STAGES,
} from "@/lib/setup/setupMaterial";
import { useMcpServerStore } from "@/store/mcpServerStore";
import { SetupScreen, useSetupStore } from "@/store/setupStore";

import DrawnCheck from "./DrawnCheck";
import {
  AgentScreen,
  BrowserScreen,
  CHATS,
  ConnectScreen,
  connectTitle,
  CopyMessage,
} from "./SetupConnect";
import SetupIntro from "./SetupIntro";

import type { SetupState } from "@/actions/setup";

export const SETUP_QUERY = {
  queryKey: ["setup"],
  queryFn: () => getSetupState(),
  // Watch the assistant only once there is something for it to work on.
  refetchInterval: (query: { state: { data?: SetupState } }) =>
    canSend(query.state.data) ? 3000 : (false as const),
};
/** Replayed with a profile already there, no resume is needed. */
function canSend(data: SetupState | undefined): boolean {
  return Boolean(data?.material && (data.material.resume || data.hasProfile));
}
const ORDER: SetupScreen[] = [
  "intro",
  "resume",
  "connect",
  "browser",
  "agent",
  "send",
];
/** The big heading beside the page. */
export const SETUP_TITLE =
  "text-agent-on-surface text-2xl leading-tight font-semibold tracking-tight text-balance break-words";
const LINK =
  "text-agent-primary rounded underline-offset-2 hover:underline focus-visible:ring-agent-primary focus:outline-none focus-visible:ring-2 disabled:opacity-50";

/**
 * The current screen and its title. Follows what is done (database, connected
 * apps) unless the user went back. Once the assistant works, always "send".
 */
export function useSetupScreen(): {
  screen: SetupScreen;
  title: string;
  stages: number;
} {
  const { data } = useQuery(SETUP_QUERY);
  const { at, otherWay, chat } = useSetupStore();
  const connectedApps = useMcpServerStore((s) => s.connectedApps);

  const material = data?.material;
  const stages = data && canSend(data) ? doneStages(data) : 0;
  const next: SetupScreen = !material
    ? "intro"
    : !canSend(data)
      ? "resume"
      : !otherWay && connectedApps.length === 0
        ? "connect"
        : "send";
  const screen = stages > 0 ? "send" : (at ?? next);
  const name = material?.firstName;
  const title = {
    intro: "One life. A different page for each job.",
    connect: connectTitle("connect", chat),
    browser: connectTitle("browser", chat),
    agent: connectTitle("agent", chat),
    resume: "Lay your resume on the page",
    send:
      stages > 0
        ? "Your assistant is working"
        : name
          ? `That’s you so far, ${name}`
          : "That’s you so far",
  }[screen];
  return { screen, title, stages };
}

/** First run, one thing per screen. */
export default function SetupSteps({
  example: job,
  onExample: onJob,
}: {
  example: ExampleJob | null;
  onExample: (job: ExampleJob | null) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const connectedApps = useMcpServerStore((s) => s.connectedApps);
  const { chat, setChat, otherWay, setOtherWay, setAt, setOpen, reset } =
    useSetupStore();
  const [busy, setBusy] = useState(false);
  const { data, isError, refetch } = useQuery(SETUP_QUERY);
  const { screen, title, stages } = useSetupScreen();
  const heading = (
    <ModalTitle as="h2" className={SETUP_TITLE}>
      {title}
    </ModalTitle>
  );

  // Which way the new screen slides in. The first one comes with the modal.
  const [shown, setShown] = useState({ screen, motion: "" });
  if (shown.screen !== screen) {
    const isBack = ORDER.indexOf(screen) < ORDER.indexOf(shown.screen);
    setShown({
      screen,
      motion: isBack ? "animate-screen-back" : "animate-screen-next",
    });
  }

  // The button that led here is gone; keep keyboard focus inside the screen.
  const screenRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (document.activeElement?.matches("body, [role=dialog]"))
      screenRef.current?.focus();
  }, [screen]);

  if (isError) {
    return (
      <div className="space-y-3">
        {heading}
        <p className="text-agent-on-surface text-xs">
          Udaan couldn&apos;t load the setup.
        </p>
        <Button size="sm" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!data)
    return (
      <div className="space-y-5">
        {heading}
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );

  const run = async (action: () => Promise<unknown>, failed: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch {
      pushToast({ title: failed, variant: "error" });
    } finally {
      setBusy(false);
    }
  };
  const start = () =>
    run(async () => {
      if (!data.material) await saveSetup();
      await refetch();
      setAt(null);
    }, "Couldn't start the setup");
  const example = () =>
    run(async () => {
      const sampleId = await runSampleJob();
      setOpen(false);
      router.push(`/job/${sampleId}`);
    }, "Could not create the sample");
  // Without an assistant: a profile from the text, then on to the first job.
  const skip = () =>
    run(async () => {
      const resume = data.material?.resume;
      if (resume) {
        const { id } = await createProfile(
          "My profile",
          profileFromText(resume.text)
        );
        setSelectedProfileId(id);
        await queryClient.invalidateQueries({ queryKey: ["profiles"] });
        pushToast({
          title: "Your resume is in your profile",
          description:
            "Udaan only sorted the lines. Check them under Profile before you send anything.",
        });
      }
      await clearSetup();
      reset();
      router.push("/job/new");
      await refetch();
    }, "Couldn't save your profile");
  const stop = () =>
    run(async () => {
      // The link opens Udaan to the internet; it goes with the setup.
      if (isTauriContext() && (screen === "browser" || otherWay === "browser"))
        await stopMcpTunnel();
      await clearSetup();
      reset();
      await refetch();
    }, "Couldn't delete the saved resume");
  const connected = () => {
    setOtherWay(null);
    setAt(null);
  };
  const back = {
    intro: null,
    resume: "intro",
    connect: data.material?.resume || !data.hasProfile ? "resume" : "intro",
    browser: "connect",
    agent: "connect",
    send: otherWay ?? "connect",
  }[screen] as SetupScreen | null;

  return (
    <div
      ref={screenRef}
      tabIndex={-1}
      className="flex min-h-full flex-col justify-between gap-4 focus:outline-none"
    >
      <div key={screen} className={cn("space-y-4", shown.motion)}>
        {heading}
        {screen === "intro" && (
          <SetupIntro
            job={job}
            onJob={onJob}
            onStart={start}
            onExample={example}
            busy={busy}
          />
        )}
        {screen === "connect" && (
          <ConnectScreen
            onConnected={connected}
            onBrowser={() => {
              setChat(null);
              setAt("browser");
            }}
            onAgent={() => setAt("agent")}
            onSkip={skip}
            busy={busy}
          />
        )}

        {screen === "browser" && (
          <BrowserScreen
            chat={chat}
            setChat={setChat}
            onAdded={() => {
              setOtherWay("browser");
              setAt(null);
            }}
          />
        )}

        {screen === "agent" && (
          <AgentScreen
            onInstalled={() => {
              setOtherWay("agent");
              setAt(null);
            }}
          />
        )}

        {screen === "resume" && (
          <>
            <p className="text-agent-on-surface text-sm">
              The old one is fine. Drop it on the page and Udaan reads it on
              this computer.
            </p>
            <p className="text-agent-on-surface-variant text-xs">
              Nothing leaves until you ask your assistant to start.
              {data.contactShared
                ? " Then it also sees your contact details, because sharing is on in Settings."
                : " Email and phone numbers are hidden then, a home address or birth date is not."}
            </p>
          </>
        )}

        {screen === "send" && stages === 0 && (
          <>
            <ol className="text-agent-on-surface list-decimal space-y-2 pl-5 text-sm">
              <li>
                {otherWay === "browser" ? (
                  CHATS[chat ?? "other"].turnOn
                ) : otherWay === "agent" ? (
                  "Start a new session in your agent."
                ) : (
                  <>
                    Quit{" "}
                    {connectedApps.length === 1
                      ? connectedApps[0]
                      : "your assistant"}{" "}
                    completely and open it again.
                  </>
                )}
              </li>
              <li>
                {otherWay ? "Send this there:" : "Send this in a new chat:"}
              </li>
            </ol>
            <CopyMessage text={SETUP_MESSAGE} autoFocus />
            <p className="text-agent-on-surface-variant text-xs">
              Have a link to one job ready.
            </p>
            <p
              role="status"
              className="text-agent-on-surface-variant flex items-center gap-2 text-xs"
            >
              <Icon
                name="loader"
                size={14}
                className="motion-safe:animate-spin"
              />
              Waiting for your assistant…
            </p>
            <details className="text-agent-on-surface-variant text-xs">
              <summary className="text-agent-on-surface cursor-pointer">
                Nothing happening?
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {otherWay === "browser" ? (
                  <li>
                    Keep Udaan open. A restart makes a new link, so add Udaan
                    again after one:{" "}
                    <button
                      type="button"
                      className={LINK}
                      onClick={() => setAt("browser")}
                    >
                      {chat && CHATS[chat].upload
                        ? "get a new file"
                        : "see your link"}
                    </button>
                    .
                  </li>
                ) : otherWay === "agent" ? (
                  <li>
                    Quit your agent completely and open it again. Many look for
                    new tools only when they start.
                  </li>
                ) : (
                  <li>
                    Closing the window is not enough. On a Mac press ⌘Q in the
                    assistant. On Windows quit it from the icon next to the
                    clock.
                  </li>
                )}
                <li>If it asks whether it may use Udaan, allow it.</li>
                <li>
                  <button
                    type="button"
                    className={LINK}
                    onClick={() => setAt("connect")}
                  >
                    Use a different app
                  </button>
                </li>
              </ul>
            </details>
          </>
        )}

        {screen === "send" && stages > 0 && (
          <>
            <ol role="status" className="space-y-3">
              {SETUP_STAGES.map((stage, i) => (
                <li
                  key={stage.id}
                  className={cn(
                    "flex items-center gap-3 text-sm",
                    i <= stages
                      ? "text-agent-on-surface"
                      : "text-agent-on-surface-variant",
                    i === stages && "font-semibold"
                  )}
                >
                  <span className="flex size-4 items-center justify-center">
                    {i < stages ? (
                      <DrawnCheck className="text-agent-success" />
                    ) : i === stages ? (
                      <Icon
                        name="loader"
                        size={16}
                        className="motion-safe:animate-spin"
                      />
                    ) : (
                      <span aria-hidden>·</span>
                    )}
                  </span>
                  {stage.label}
                </li>
              ))}
            </ol>
            <p className="text-agent-on-surface-variant text-xs">
              {stages === 2
                ? "Look at the chat: it's asking you for a job."
                : "If a step doesn't move, look at the chat. It may be waiting for you."}
            </p>
          </>
        )}
      </div>

      {screen !== "intro" && (
        <p className="flex flex-wrap justify-between gap-4 text-xs">
          {stages === 0 && back ? (
            <button
              type="button"
              className={LINK}
              onClick={() =>
                screen === "browser" && chat ? setChat(null) : setAt(back)
              }
            >
              Back
            </button>
          ) : (
            <span />
          )}
          {data.material && (
            <button
              type="button"
              className={LINK}
              disabled={busy}
              onClick={stop}
            >
              {data.material.resume
                ? "Stop and delete my resume text"
                : "Stop the setup"}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
