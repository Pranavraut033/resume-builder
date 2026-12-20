"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { isExternalHref } from "@/lib/externalLink";

const BACK = "back";

/**
 * While `isDirty`, confirm before the user reloads, closes the window,
 * clicks an in-app link, or presses the browser back button. Render a
 * confirm dialog from `isPending`, wiring `confirmLeave` / `cancelLeave`.
 */
export function useUnsavedGuard(
  isDirty: boolean,
  message = "You have unsaved changes."
) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const leavingRef = useRef(false);
  const sentinelRef = useRef(false);

  useEffect(() => {
    if (!isDirty) {
      // While clean, a back press pops our sentinel (if any): note that it is
      // gone, so the next dirty spell pushes a fresh one.
      const onPop = () => {
        sentinelRef.current = false;
      };
      window.addEventListener("popstate", onPop);
      return () => window.removeEventListener("popstate", onPop);
    }
    leavingRef.current = false;

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);

    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement)?.closest("a");
      const href = anchor?.getAttribute("href");
      if (!href || isExternalHref(href)) return;
      e.preventDefault();
      setPending(href);
    };
    document.addEventListener("click", onClick, true);

    // Back button: a sentinel entry on top of the current page absorbs the
    // first back press; we re-push it and ask before really leaving.
    // One sentinel per mount: autosave flips isDirty many times, and a new
    // entry each time would bury the previous page under them.
    // ponytail: that one sentinel stays after a save (one extra back press).
    if (!sentinelRef.current) {
      sentinelRef.current = true;
      window.history.pushState(window.history.state, "", window.location.href);
    }
    const onPopState = () => {
      if (leavingRef.current) return;
      window.history.pushState(window.history.state, "", window.location.href);
      setPending(BACK);
    };
    window.addEventListener("popstate", onPopState);

    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState);
    };
  }, [isDirty]);

  const confirmLeave = useCallback(() => {
    if (pending === BACK) {
      leavingRef.current = true;
      window.history.go(-2); // past the sentinel and the page itself
    } else if (pending) {
      router.push(pending);
    }
    setPending(null);
  }, [pending, router]);

  const cancelLeave = useCallback(() => setPending(null), []);

  return { isPending: pending !== null, message, confirmLeave, cancelLeave };
}
