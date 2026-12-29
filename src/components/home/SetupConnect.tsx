"use client";

import { useQuery } from "@tanstack/react-query";
import { Fragment, ReactNode, useState } from "react";

import ChatGptIcon from "@/components/icons/ChatGptIcon";
import ClaudeIcon from "@/components/icons/ClaudeIcon";
import CodexIcon from "@/components/icons/CodexIcon";
import GeminiIcon from "@/components/icons/GeminiIcon";
import { useClaudeLink, useConnectApp } from "@/components/settings/McpHelpers";
import { Button, Icon } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { cn } from "@/lib/cn";
import { openExternalUrl } from "@/lib/externalLink";
import { connectClaudeDesktop, connectCodex } from "@/lib/mcpServer";
import { downloadBlob } from "@/lib/pdfExport";
import {
  loadPluginParts,
  pluginFiles,
  pluginZip,
} from "@/lib/setup/chatPlugin";
import { INSTALL_MESSAGE } from "@/lib/setup/setupMaterial";
import { BrowserChat, useSetupStore } from "@/store/setupStore";

import DrawnCheck from "./DrawnCheck";

export const LOGOS = {
  claude: <ClaudeIcon className="text-assistant-claude-logo" />,
  codex: <CodexIcon className="text-assistant-codex" />,
  chatgpt: <ChatGptIcon />,
  gemini: <GeminiIcon className="text-assistant-gemini" />,
};

/**
 * Chats that add Udaan by its private link. The menu names come from each
 * chat's own help pages (Dec 2026).
 */
export const CHATS: Record<
  BrowserChat,
  {
    name: string;
    icon: ReactNode;
    /** Where its connectors live. */
    url?: string;
    steps: (link: string) => ReactNode[];
    /** It takes a plugin file, so nobody has to fill in its form. */
    upload?: { url: string; steps: ReactNode[] };
    /** Why its menu may be missing. */
    missing?: string;
    /** First step on the last screen. */
    turnOn: ReactNode;
  }
> = {
  chatgpt: {
    name: "ChatGPT",
    icon: LOGOS.chatgpt,
    url: "https://chatgpt.com/plugins",
    steps: (link) => [
      <>
        There, choose <strong>+</strong>, then{" "}
        <strong>Add custom MCP server</strong>.
      </>,
      <>
        Fill it in like this:
        <dl className="bg-agent-surface-container mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-lg px-4 py-3 text-xs">
          {[
            ["Name", "Udaan"],
            ["Connection URL", link],
            ["Authentication", "No authentication"],
          ].map(([label, value]) => (
            <Fragment key={label}>
              <dt className="text-agent-on-surface-variant">{label}</dt>
              <dd className="truncate font-semibold">{value}</dd>
            </Fragment>
          ))}
        </dl>
      </>,
      <>
        ChatGPT warns about any server. This is your own Udaan: choose{" "}
        <strong>I understand and want to continue</strong>, then{" "}
        <strong>Create as a plugin</strong>.
      </>,
    ],
    turnOn: (
      <>
        Start a new chat in ChatGPT, type <strong>@</strong> and pick Udaan.
      </>
    ),
  },
  gemini: {
    name: "Gemini",
    icon: LOGOS.gemini,
    url: "https://gemini.google.com",
    steps: () => [
      <>
        There, open <strong>Settings</strong>, then{" "}
        <strong>Connected Apps</strong>.
      </>,
      <>
        Under <strong>Custom apps</strong>, paste the link and choose{" "}
        <strong>Next</strong>. Leave the advanced fields empty.
      </>,
      <>
        Name it Udaan and choose <strong>Connect</strong>. If Gemini warns you,
        go on: this is your own Udaan.
      </>,
    ],
    // Google's help page says US only; it worked from the EU (Dec 2026).
    missing:
      "Google doesn't offer it to everyone yet. It needs a personal account with History on.",
    turnOn: (
      <>
        Start a new chat in Gemini, type <strong>@</strong> and pick Udaan.
      </>
    ),
  },
  claude: {
    name: "Claude",
    icon: LOGOS.claude,
    url: "https://claude.ai/customize/connectors",
    upload: {
      url: "https://claude.ai/customize/plugins",
      steps: [
        <>
          There, choose <strong>Add</strong>, then{" "}
          <strong>Upload plugin</strong>.
        </>,
        <>
          Open Udaan. If asked, choose <strong>Connect</strong>.
        </>,
      ],
    },
    steps: () => [
      <>
        There, choose <strong>+ Add</strong>, then{" "}
        <strong>Add custom connector</strong>.
      </>,
      "Paste the link and name it Udaan.",
      <>
        Choose <strong>No sign-in</strong>, then <strong>Add</strong>.
      </>,
    ],
    turnOn: (
      <>
        Start a new chat in Claude. Under <strong>+</strong>, then{" "}
        <strong>Connectors</strong>, switch Udaan on.
      </>
    ),
  },
  other: {
    name: "your chat",
    icon: null,
    steps: () => [
      "Find connectors or MCP servers in its settings.",
      "Add one with this link.",
      "Name it Udaan, without sign-in.",
    ],
    turnOn: "Start a new chat with Udaan switched on.",
  },
};

const CARD =
  "shadow-key focus-visible:ring-offset-agent-surface flex items-center rounded-xl text-left transition-[translate,scale] duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-98 disabled:active:scale-100";
const PLAIN =
  "bg-agent-surface-container text-agent-on-surface focus-visible:ring-agent-primary";

/** One way to connect; the whole card is the button. */
function AssistantCard({
  look,
  icon,
  title,
  note,
  isDone = false,
  disabled = false,
  onClick,
}: {
  look: string;
  icon: ReactNode;
  title: string;
  note: string;
  isDone?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(CARD, "gap-4 px-5 py-3 enabled:hover:translate-x-1", look)}
    >
      <span className="flex size-9 shrink-0 items-center justify-center">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-tight font-semibold">
          {title}
        </span>
        <span className="mt-0.5 block text-xs opacity-80">{note}</span>
      </span>
      <Icon
        name={isDone ? "check" : "arrowRight"}
        size={16}
        className="shrink-0"
      />
    </button>
  );
}

function OneClickCard({
  appName,
  connect,
  note,
  ...card
}: {
  look: string;
  icon: ReactNode;
  appName: string;
  note: string;
  connect: () => Promise<unknown>;
}) {
  const { state, wasConnected, onClick } = useConnectApp({ appName, connect });
  const isDone = wasConnected || state === "done";
  return (
    <AssistantCard
      {...card}
      title={appName}
      note={state === "busy" ? "Connecting…" : isDone ? "Connected" : note}
      isDone={isDone}
      disabled={state !== "idle"}
      onClick={onClick}
    />
  );
}

export function ConnectScreen({
  onConnected,
  onBrowser,
  onAgent,
  onSkip,
  busy,
}: {
  onConnected: () => void;
  onBrowser: () => void;
  onAgent: () => void;
  onSkip: () => void;
  busy: boolean;
}) {
  return (
    <>
      <p className="text-agent-on-surface-variant text-sm">
        Use the AI you already have.
      </p>
      <div className="grid gap-3">
        <OneClickCard
          look="bg-assistant-claude text-white focus-visible:ring-assistant-claude"
          icon={<ClaudeIcon className="size-9" />}
          appName="Claude Desktop"
          note="One click, any plan"
          connect={() => connectClaudeDesktop().then(onConnected)}
        />
        <OneClickCard
          look="bg-assistant-codex text-white focus-visible:ring-assistant-codex"
          icon={<CodexIcon className="size-9" />}
          appName="Codex"
          note="One click, ChatGPT plan"
          connect={() => connectCodex().then(onConnected)}
        />
        <AssistantCard
          look={PLAIN}
          icon={
            <span className="grid grid-cols-2 gap-1 [&>svg]:size-4 [&>svg:last-child]:col-span-2 [&>svg:last-child]:mx-auto">
              {LOGOS.chatgpt}
              {LOGOS.gemini}
              {LOGOS.claude}
            </span>
          }
          title="A chat in my browser"
          note="ChatGPT, Gemini, Claude"
          onClick={onBrowser}
        />
        <AssistantCard
          look={PLAIN}
          icon={
            <span aria-hidden className="font-mono text-lg font-semibold">
              &gt;_
            </span>
          }
          title="Another agent"
          note="Any that supports MCP"
          onClick={onAgent}
        />
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onSkip}
        className="text-agent-primary focus-visible:ring-agent-primary rounded text-sm underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 disabled:opacity-50"
      >
        Not now, add a job without an assistant
      </button>
    </>
  );
}

/** A browser chat can't see this computer, so it gets a private link. */
export function BrowserScreen({ onAdded }: { onAdded: () => void }) {
  const { link, busy, start } = useClaudeLink();
  const { chat, setChat } = useSetupStore();
  const { pushToast } = useToast();
  const [opened, setOpened] = useState(false);
  const [byForm, setByForm] = useState(false);

  if (!chat)
    return (
      <>
        <p className="text-agent-on-surface text-sm">
          It can&apos;t see your computer. Pick yours and Udaan makes a private
          link for it, which works only while Udaan is open.
        </p>
        <div className="grid grid-cols-2 gap-3">
          {(Object.keys(CHATS) as BrowserChat[]).map((id) => (
            <button
              key={id}
              type="button"
              className={cn(CARD, PLAIN, "gap-3 px-4 py-4 font-semibold")}
              onClick={() => {
                setOpened(false);
                setByForm(false);
                setChat(id);
                if (!link) void start();
              }}
            >
              <span className="[&>svg]:size-7">
                {CHATS[id].icon ?? <Icon name="plus" size={28} />}
              </span>
              {id === "other" ? "Another" : CHATS[id].name}
            </button>
          ))}
        </div>
        <p className="text-agent-on-surface-variant text-xs">
          The link goes through Cloudflare, a company that passes web traffic
          on. You can switch it off in Settings at any time.
        </p>
      </>
    );

  if (!link)
    return (
      <div role="status" className="space-y-4">
        <p className="text-agent-on-surface text-sm">
          {busy
            ? "Making your private link. This can take half a minute."
            : "There is no link yet."}
        </p>
        <Button onClick={start} disabled={busy}>
          {busy ? "Making your link…" : "Make my private link"}
        </Button>
      </div>
    );

  if (CHATS[chat].upload && !byForm)
    return (
      <PluginSteps
        chat={chat}
        link={link}
        onAdded={onAdded}
        onNoUpload={() => setByForm(true)}
      />
    );

  const { name, url, steps, missing } = CHATS[chat];
  const copyAndOpen = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      pushToast({ title: "Couldn't copy to clipboard", variant: "error" });
      return;
    }
    setOpened(true);
    if (url) await openExternalUrl(url);
    else pushToast({ title: "Link copied" });
  };
  return (
    <>
      <Button variant={opened ? "secondary" : "primary"} onClick={copyAndOpen}>
        <Icon name="copy" size={18} />
        {url ? `Copy link and open ${name}` : "Copy link"}
      </Button>
      <ol className="text-agent-on-surface list-decimal space-y-2 pl-5 text-sm">
        {steps(link).map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      <Button variant={opened ? "primary" : "secondary"} onClick={onAdded}>
        I&apos;ve added it
      </Button>
      <p className="text-agent-on-surface-variant text-xs">
        {chat !== "claude" &&
          `No such menu? ${missing ?? "Your plan may not have it yet."} `}
        Don&apos;t share the link: it can change your resumes.
      </p>
    </>
  );
}

/** See what is in the plugin file, download it, upload it. */
function PluginSteps({
  chat,
  link,
  onAdded,
  onNoUpload,
}: {
  chat: BrowserChat;
  link: string;
  onAdded: () => void;
  onNoUpload: () => void;
}) {
  const { pushToast } = useToast();
  const [saved, setSaved] = useState(false);
  const { data: parts, isError } = useQuery({
    queryKey: ["chat-plugin"],
    queryFn: loadPluginParts,
    staleTime: Infinity,
  });
  const { name, upload } = CHATS[chat];
  const files = parts && pluginFiles(link, parts.skill);
  const download = async () => {
    if (!parts || !files) return;
    downloadBlob(
      new Blob([pluginZip(files, parts.icon) as Uint8Array<ArrayBuffer>], {
        type: "application/zip",
      }),
      "Udaan-plugin.zip"
    );
    setSaved(true);
    pushToast({
      title: "Udaan-plugin.zip is saved",
      description: "Look in your downloads folder.",
    });
    await openExternalUrl(upload!.url);
  };
  return (
    <>
      <div className="text-agent-on-surface space-y-2 text-sm">
        <p>Upload one small file. All it holds:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>your private link to Udaan</li>
          <li>instructions for working with your resumes</li>
          <li>Udaan&apos;s name and icon</li>
        </ul>
        <p>Your resume is not in the file.</p>
      </div>
      {files && (
        <details className="text-agent-on-surface-variant text-xs">
          <summary className="text-agent-on-surface cursor-pointer">
            Read the files
          </summary>
          <div
            tabIndex={0}
            role="region"
            aria-label="Files in the plugin"
            className="bg-agent-surface-container focus-visible:ring-agent-primary mt-2 max-h-48 space-y-3 overflow-y-auto rounded-lg p-3 focus:outline-none focus-visible:ring-2"
          >
            {Object.entries(files).map(([path, text]) => (
              <div key={path}>
                <p className="text-agent-on-surface font-semibold">{path}</p>
                <pre className="font-mono break-words whitespace-pre-wrap">
                  {text}
                </pre>
              </div>
            ))}
          </div>
        </details>
      )}
      <Button
        variant={saved ? "secondary" : "primary"}
        onClick={download}
        disabled={!files}
      >
        <Icon name="download" size={18} />
        Download and open {name}
      </Button>
      {isError && (
        <p role="alert" className="text-agent-error text-xs">
          Udaan couldn&apos;t make the file. Use the link instead.
        </p>
      )}
      <ol className="text-agent-on-surface list-decimal space-y-2 pl-5 text-sm">
        {upload!.steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      <Button variant={saved ? "primary" : "secondary"} onClick={onAdded}>
        I&apos;ve added it
      </Button>
      <p className="text-agent-on-surface-variant text-xs">
        Don&apos;t share the file: whoever has it can change your resumes.{" "}
        <button
          type="button"
          onClick={onNoUpload}
          className="text-agent-primary focus-visible:ring-agent-primary rounded underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2"
        >
          No upload there? Use the link
        </button>
      </p>
    </>
  );
}

/** For agents on this computer that can install things themselves. */
export function AgentScreen({ onInstalled }: { onInstalled: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <p className="text-agent-on-surface text-sm">
        Works with agents on this computer that support MCP, such as Claude Code
        or Antigravity.
      </p>
      <CopyMessage
        text={INSTALL_MESSAGE}
        isQuiet={copied}
        onCopied={() => setCopied(true)}
        autoFocus
      />
      <Button variant={copied ? "primary" : "secondary"} onClick={onInstalled}>
        It&apos;s installed
      </Button>
    </>
  );
}

/** A message to paste into the assistant, with its copy button. */
export function CopyMessage({
  text,
  onCopied,
  isQuiet = false,
  autoFocus,
}: {
  text: string;
  onCopied?: () => void;
  /** Another button is the next step now. */
  isQuiet?: boolean;
  autoFocus?: boolean;
}) {
  const { pushToast } = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onCopied?.();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast({ title: "Couldn't copy to clipboard", variant: "error" });
    }
  };
  return (
    <div className="bg-agent-surface-container space-y-3 rounded-xl p-4">
      <p className="text-agent-on-surface text-sm break-words select-all">
        {text}
      </p>
      <Button
        onClick={copy}
        variant={isQuiet ? "secondary" : "primary"}
        className={isQuiet ? undefined : "shadow-key!"}
        autoFocus={autoFocus}
      >
        {/* Both labels share one cell, so the button keeps its size. */}
        <span className="grid place-items-center">
          <span
            className={cn(
              "flex items-center gap-2 [grid-area:1/1]",
              copied && "invisible"
            )}
          >
            <Icon name="copy" size={16} />
            Copy message
          </span>
          {copied && (
            <span className="flex items-center gap-2 [grid-area:1/1]">
              <DrawnCheck />
              Copied
            </span>
          )}
        </span>
      </Button>
    </div>
  );
}
