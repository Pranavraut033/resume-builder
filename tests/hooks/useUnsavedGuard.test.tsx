import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useUnsavedGuard } from "@/hooks/useUnsavedGuard";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

function fireBeforeUnload() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe("useUnsavedGuard", () => {
  it("prevents beforeunload only while dirty", () => {
    const { rerender } = renderHook(({ dirty }) => useUnsavedGuard(dirty), {
      initialProps: { dirty: false },
    });
    expect(fireBeforeUnload()).toBe(false);

    rerender({ dirty: true });
    expect(fireBeforeUnload()).toBe(true);

    rerender({ dirty: false });
    expect(fireBeforeUnload()).toBe(false);
  });

  it("removes the listener on unmount", () => {
    const { unmount } = renderHook(() => useUnsavedGuard(true));
    expect(fireBeforeUnload()).toBe(true);

    unmount();
    expect(fireBeforeUnload()).toBe(false);
  });

  it("asks before the back button leaves while dirty", () => {
    const { result } = renderHook(() => useUnsavedGuard(true));
    expect(result.current.isPending).toBe(false);

    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.isPending).toBe(true);
  });
});
