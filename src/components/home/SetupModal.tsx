"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { ReactNode, useEffect, useMemo, useState } from "react";

import { getResumeByJobId } from "@/actions/job";
import { clearSetup, markSetupSeen } from "@/actions/setup";
import { Button, Icon, Modal, ModalTitle } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import {
  EXAMPLE_ALL,
  EXAMPLE_JOBS,
  ExampleJob,
  Strip,
  stripsFromResume,
  stripsFromText,
} from "@/lib/setup/resumeStrips";
import { AUDIT_MESSAGE } from "@/lib/setup/setupMaterial";
import { useMcpServerStore } from "@/store/mcpServerStore";
import { useSetupStore } from "@/store/setupStore";

import DrawnCheck from "./DrawnCheck";
import EmptyState from "./EmptyState";
import { ChatPicture, CHATS, LOGOS } from "./SetupConnect";
import SetupPage from "./SetupPage";
import SetupResume from "./SetupResume";
import SetupSteps, {
  SETUP_QUERY,
  SETUP_TITLE,
  useSetupScreen,
} from "./SetupSteps";

const NO_STRIPS: Strip[] = [];
const PLAY_AFTER_MS = 1800;

/** Words on the left, the one page on the right. Mounted while open. */
function SetupBody({ done }: { done: ReactNode }) {
  const { data, refetch } = useQuery(SETUP_QUERY);
  const setAt = useSetupStore((s) => s.setAt);
  const { otherWay, chat } = useSetupStore();
  const connectedApps = useMcpServerStore((s) => s.connectedApps);
  const { screen, stages } = useSetupScreen();
  const jobId = data?.jobId ?? null;
  const { data: made } = useQuery({
    queryKey: ["setup-resume", jobId],
    queryFn: async () => (await getResumeByJobId(jobId!)).contentJson,
    enabled: jobId !== null,
  });

  // The example shows the change once by itself; a click takes over.
  const [example, setExample] = useState<ExampleJob | null>(null);
  const [touched, setTouched] = useState(false);
  const isIntro = jobId === null && screen === "intro";
  useEffect(() => {
    if (!isIntro || touched) return;
    const timer = setTimeout(() => setExample("frontend"), PLAY_AFTER_MS);
    return () => clearTimeout(timer);
  }, [isIntro, touched]);

  const material = data?.material;
  const text = material?.resume?.text;
  const firstName = material?.firstName ?? null;
  const own = useMemo(
    () => (text ? stripsFromText(text, firstName) : NO_STRIPS),
    [text, firstName]
  );
  const finished = useMemo(
    () => (made ? stripsFromResume(made) : NO_STRIPS),
    [made]
  );

  const isConnecting = ["connect", "browser", "agent"].includes(screen);
  const app = connectedApps.length === 1 ? connectedApps[0] : null;
  const logo =
    otherWay === "browser"
      ? CHATS[chat ?? "other"].icon
      : otherWay === "agent"
        ? null
        : app === "Claude Desktop"
          ? LOGOS.claude
          : app === "Codex"
            ? LOGOS.codex
            : null;
  const page =
    jobId !== null
      ? {
          name: made?.header.name ?? firstName,
          note: made?.header.headline ?? "",
          strips: finished,
        }
      : isIntro
        ? {
            name: "Katja Brennholz",
            note: "Example, a made-up person",
            strips: example ? EXAMPLE_JOBS[example].strips : EXAMPLE_ALL,
            tint: example ? "bg-primary-100" : undefined,
          }
        : screen !== "resume" && own.length > 0
          ? {
              name: firstName ?? "Your resume",
              note:
                stages > 0
                  ? "Being rewritten for one job"
                  : "Everything so far",
              strips: own,
            }
          : { name: null, note: "", strips: NO_STRIPS };

  return (
    <div className="grid md:h-[33.5rem] md:grid-cols-[1fr_28rem]">
      <div className="p-8 md:overflow-y-auto">
        {done || (
          <SetupSteps
            example={example}
            onExample={(job) => {
              setTouched(true);
              setExample(job);
            }}
          />
        )}
      </div>
      <SetupPage
        {...page}
        picture={
          jobId === null &&
          screen === "browser" &&
          chat &&
          CHATS[chat].picture && <ChatPicture chat={chat} />
        }
        logo={
          logo && !isIntro && !isConnecting ? (
            <span className="shrink-0 [&>svg]:size-8">{logo}</span>
          ) : null
        }
      >
        {jobId !== null || isIntro ? null : screen === "resume" ? (
          <SetupResume
            saved={material?.resume ?? null}
            onSaved={async () => {
              await refetch();
              setAt(null);
            }}
          />
        ) : null}
      </SetupPage>
    </div>
  );
}

/**
 * The first-run steps in a modal, plus the card on the dashboard that reopens
 * it. Opens by itself once, on the very first launch. Beside the sample job
 * there is no card: the sample banner opens it. Settings can play it again.
 */
export default function SetupModal({ showCard }: { showCard: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { isOpen, setOpen, reset } = useSetupStore();
  const [busy, setBusy] = useState(false);
  const { data } = useQuery(SETUP_QUERY);
  const jobId = data?.jobId ?? null;
  const started = Boolean(data?.material);
  const firstName = data?.material?.firstName;
  const ready = firstName
    ? `${firstName}, your first resume is ready`
    : "Your first resume is ready";

  const copyAudit = async () => {
    try {
      await navigator.clipboard.writeText(AUDIT_MESSAGE);
      pushToast({
        title: "Copied",
        description: "Paste it into a new chat with your assistant.",
      });
    } catch {
      pushToast({ title: "Couldn't copy to clipboard", variant: "error" });
    }
  };

  useEffect(() => {
    if (!data || data.seen || !showCard) return;
    setOpen(true);
    queryClient.setQueryData(SETUP_QUERY.queryKey, { ...data, seen: true });
    void markSetupSeen();
  }, [data, showCard, setOpen, queryClient]);

  // Ends the setup; with `open`, goes to the finished resume.
  const finish = async (open: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await clearSetup();
      reset();
      if (open) router.push(`/job/${jobId}`);
      await queryClient.invalidateQueries({ queryKey: SETUP_QUERY.queryKey });
    } catch {
      pushToast({ title: "Couldn't finish the setup", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {!showCard ? null : jobId !== null ? (
        <EmptyState title={ready}>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => finish(true)} disabled={busy}>
              Open your resume
            </Button>
            <Button
              variant="secondary"
              onClick={() => finish(false)}
              disabled={busy}
            >
              Dismiss
            </Button>
          </div>
        </EmptyState>
      ) : (
        <EmptyState
          title={
            started
              ? "Your setup isn't finished"
              : "Your resume, made for the job you want"
          }
        >
          <p className="text-agent-on-surface-variant text-sm">
            {started
              ? "Pick up where you left off."
              : "See what Udaan makes of it, then try it with yours."}
          </p>
          <Button onClick={() => setOpen(true)}>
            {started ? "Continue setup" : "Start"}
          </Button>
        </EmptyState>
      )}

      <Modal
        isOpen={isOpen}
        onClose={() => setOpen(false)}
        size="lg"
        title={null}
        cancelLabel={null}
      >
        <SetupBody
          done={
            jobId !== null && (
              <div className="flex min-h-full flex-col justify-between gap-6">
                <div className="space-y-4">
                  <ModalTitle as="h2" className={SETUP_TITLE}>
                    {ready}
                  </ModalTitle>
                  <p role="status" className="flex gap-3 text-sm">
                    <DrawnCheck
                      ring
                      className="text-agent-success mt-0.5 size-6"
                    />
                    Read it before you send it. You can change every line.
                  </p>
                  <Button
                    className="shadow-key!"
                    autoFocus
                    onClick={() => finish(true)}
                    disabled={busy}
                  >
                    Open your resume
                    <Icon name="arrowRight" size={18} />
                  </Button>
                </div>
                <div className="space-y-3">
                  <h3 className="font-semibold">There is more it can do</h3>
                  <p className="text-agent-on-surface-variant text-xs">
                    Your assistant can also write the cover letter, find jobs
                    and say how well you match. A good next step is a check of
                    your resume, so every later one starts better.
                  </p>
                  <Button variant="secondary" onClick={copyAudit}>
                    <Icon name="copy" size={16} />
                    Copy &quot;Audit my resume&quot;
                  </Button>
                </div>
              </div>
            )
          }
        />
      </Modal>
    </>
  );
}
