import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/ToastProvider";
import { useResumeEditor } from "@/contexts/ResumeEditorContext";
import { setSelectedProfileId } from "@/hooks/useProfileSelection";
import { SAMPLE_BASE_PROFILE } from "@/lib/sample/fixtures";
import { ResumeJSON } from "@/types/resume";

// The stored row, as the database would hold it.
const db = vi.hoisted(() => ({ row: null as unknown, gate: null as unknown }));

vi.mock("@/actions/profile", () => ({
  getAllProfiles: async () => [{ id: 1, label: "Me", name: "", email: "" }],
  getProfileById: async () => structuredClone(db.row),
  updateProfile: vi.fn(async (_id: number, resume: ResumeJSON) => {
    await db.gate;
    // Like the real table, a row does not read back byte for byte the same.
    const header = { ...resume.header, website: "" };
    db.row = structuredClone({ ...resume, header, label: "Me" });
  }),
  deleteProfile: vi.fn(),
}));
vi.mock("@/actions/job", () => ({ getDefaultCustomization: async () => null }));
vi.mock("@/components/job-v2/DocumentCanvas", () => ({
  DocumentCanvas: () => {
    const { resume, updateResumeState } = useResumeEditor();
    return (
      <input
        aria-label="summary"
        value={resume.summary}
        onChange={() => {}}
        onClick={() => updateResumeState({ summary: `${resume.summary}+mine` })}
        // Like a bullet list: commits on blur, changed or not.
        onBlur={() => updateResumeState({ summary: resume.summary })}
      />
    );
  },
}));
for (const name of [
  "BaseProfileIntro",
  "DefaultTemplatePanel",
  "ImportJsonModal",
  "ImportResumeModal",
  "ProfileAuditPanel",
  "ResumeRulesPanel",
  "UnsavedChangesGuard",
]) {
  vi.doMock(`@/components/profile/${name}`, () => ({ [name]: () => null }));
}

const { default: ProfilePage } = await import("@/app/profile/page");

const stored = () => (db.row as ResumeJSON).summary;
const setStored = (summary: string) => {
  db.row = { ...SAMPLE_BASE_PROFILE, summary, label: "Me" };
};
const shown = () => screen.getByLabelText<HTMLInputElement>("summary");
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const refocus = async () => {
  act(() => focusManager.onFocus());
  await tick(50);
};

describe("profile page", () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    db.gate = null;
    setStored("old");
    setSelectedProfileId(1);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <ProfilePage />
        </ToastProvider>
      </QueryClientProvider>
    );
    await tick(50);
    expect(shown().value).toBe("old");
  });
  afterEach(() => vi.useRealTimers());

  it("takes in a change made elsewhere, and saves the next edit on top of it", async () => {
    setStored("assistant");
    await refocus();
    expect(shown().value).toBe("assistant");
    act(() => shown().click());
    await tick(1000);
    expect(stored()).toBe("assistant+mine");
  });

  it("never drops an edit that is waiting to be saved or being saved", async () => {
    let release = () => {};
    db.gate = new Promise<void>((resolve) => (release = resolve));
    act(() => shown().click());
    await refocus();
    expect(shown().value).toBe("old+mine");
    await tick(1000); // save started, held at the gate
    await refocus();
    expect(shown().value).toBe("old+mine");
    release();
    await tick(50);
    await refocus();
    expect(shown().value).toBe("old+mine");
    expect(stored()).toBe("old+mine");
  });

  it("does not reset the editor after its own save", async () => {
    act(() => shown().click());
    const before = shown();
    await tick(1000);
    await refocus();
    expect(shown()).toBe(before); // same DOM node: not remounted
  });

  it("does not save an unchanged copy over a newer row on blur", async () => {
    setStored("assistant");
    act(() => {
      focusManager.onFocus();
      fireEvent.blur(shown());
    });
    await tick(1000);
    expect(stored()).toBe("assistant");
    expect(shown().value).toBe("assistant");
  });
});
