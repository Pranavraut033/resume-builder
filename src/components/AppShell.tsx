"use client";

import {
  focusManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { getAllProfiles } from "@/actions/profile";
import { ModelSelector } from "@/components/ModelSelector";
import Sidebar from "@/components/Nav";
import { AppUpdaterProvider } from "@/contexts/AppUpdaterContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { useProfileSelection } from "@/hooks/useProfileSelection";
import { cn } from "@/lib/cn";

import { AiConsentGate } from "./AiConsentGate";
import { CacheInitializer } from "./CacheInitializer";
import { ExternalLinkGuard } from "./ExternalLinkGuard";
import { KeychainNoticeGate } from "./KeychainNoticeGate";
import { McpServerAutostart } from "./McpServerAutostart";
import { Header } from "./ui";
import { ToastProvider } from "./ui/ToastProvider";
import { UpdatePrompt } from "./UpdatePrompt";
import { WhatsNewGate } from "./WhatsNewGate";

interface AppShellProps {
  children: React.ReactNode;
}
export const queryClient = new QueryClient();

// TanStack only listens to visibilitychange, which never fires when the user
// comes back from another window (an assistant, a second app window) that did
// not fully cover this one.
if (typeof window !== "undefined") {
  focusManager.setEventListener((onFocus) => {
    const listener = () => onFocus();
    window.addEventListener("visibilitychange", listener);
    window.addEventListener("focus", listener);
    return () => {
      window.removeEventListener("visibilitychange", listener);
      window.removeEventListener("focus", listener);
    };
  });
}

export default function AppShell({ children }: AppShellProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AppUpdaterProvider>
            <AppShellContent>{children}</AppShellContent>
            <CacheInitializer />
            <ExternalLinkGuard />
            <KeychainNoticeGate />
            <AiConsentGate />
            <McpServerAutostart />
            <UpdatePrompt />
            <WhatsNewGate />
          </AppUpdaterProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function AppShellContent({ children }: AppShellProps) {
  const pathname = usePathname();
  const isFullScreenRoute = pathname.startsWith("/job/");
  const { selectedProfileId } = useProfileSelection();
  const { data: profiles = [] } = useQuery({
    queryKey: ["profiles"],
    queryFn: getAllProfiles,
  });
  // Same fallback as getProfileById(null): no stored selection -> first profile.
  const activeProfile =
    profiles.find((p) => p.id === selectedProfileId) ?? profiles[0];

  if (isFullScreenRoute) {
    return (
      <div className="bg-agent-bg text-agent-on-bg h-screen overflow-hidden">
        {children}
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header
          left={
            pathname === "/profile" ? (
              // The profile page portals its toolbar in here.
              <div id="page-header-slot" className="flex w-full" />
            ) : (
              <Link
                href="/profile"
                className="text-agent-on-surface hover:text-agent-primary block max-w-sm truncate text-sm font-medium transition-colors"
              >
                {activeProfile
                  ? activeProfile.name || activeProfile.label
                  : "Set up profile"}
              </Link>
            )
          }
          right={<ModelSelector variant="compact" />}
        />
        <main className="flex-1 overflow-x-hidden overflow-y-auto px-6 py-6">
          <div
            className={cn(
              "mx-auto w-full",
              // The profile canvas and sidebar scroll inside this height.
              pathname === "/profile" ? "xl:h-full" : "max-w-6xl"
            )}
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
