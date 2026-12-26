import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/ToastProvider";
import { JobPageProvider, useJobPageContext } from "@/contexts/JobPageContext";
import { JobPageData } from "@/hooks/useJobPageDataQuery";
import { SAMPLE_BASE_PROFILE } from "@/lib/sample/fixtures";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";

// The stored rows, as the database would hold them.
const db = vi.hoisted(() => ({
  resume: null as never as Record<string, unknown>,
  coverLetter: null as never as Record<string, unknown>,
}));

vi.mock("next/navigation", () => {
  const router = { replace: vi.fn(), push: vi.fn() };
  const params = new URLSearchParams();
  return {
    usePathname: () => "/job/7",
    useRouter: () => router,
    useSearchParams: () => params,
  };
});
vi.mock("@/actions/profile", () => ({ getProfileById: async () => ({}) }));
vi.mock("@/actions/job", () => ({
  getJob: async () => ({ id: 7 }),
  getResumeByJobId: async () => structuredClone(db.resume),
  getCoverLetterByJobId: async () => structuredClone(db.coverLetter),
  updateOrCreateCustomization: vi.fn(async (look: { id: number }) => {
    const row = look.id === 1 ? db.resume : db.coverLetter;
    // The real action stamps the row on every save.
    row.customizations = { ...structuredClone(look), updatedAt: new Date() };
  }),
}));
vi.mock("@/lib/pdfExport", () => ({}));
vi.mock("@/lib/fontLoader", () => ({ loadGoogleFont: vi.fn() }));
vi.mock("@/components/job-v2/PdfPreviewModal", () => ({
  PdfPreviewModal: () => null,
}));

const look = (id: number, template: string) => ({
  ...DEFAULT_CUSTOMIZATION,
  id,
  template,
});
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const refocus = async () => {
  act(() => focusManager.onFocus());
  await tick(50);
};
const storedLook = () => db.resume.customizations as Record<string, unknown>;

function setup(reactStrictMode = false) {
  const serverData = structuredClone({
    ...db,
    job: { id: 7 },
    profile: SAMPLE_BASE_PROFILE,
  }) as unknown as JobPageData;
  const client = new QueryClient();
  return renderHook(() => useJobPageContext(), {
    reactStrictMode,
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>
        <ToastProvider>
          <JobPageProvider jobId={7} serverData={serverData}>
            {children}
          </JobPageProvider>
        </ToastProvider>
      </QueryClientProvider>
    ),
  }).result;
}

describe("job page", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    db.resume = {
      contentJson: SAMPLE_BASE_PROFILE,
      customizations: look(1, "old"),
    };
    db.coverLetter = { contentText: "Hi", customizations: look(2, "letter") };
  });
  afterEach(() => vi.useRealTimers());

  it("keeps a look set elsewhere when the next style edit is saved", async () => {
    const page = setup();
    await tick(50);
    storedLook().template = "assistant";
    await refocus();
    expect(page.current.customization.template).toBe("assistant");
    act(() => page.current.updateCustomizationState({ fontFamily: "Lato" }));
    await tick(700);
    expect(storedLook()).toMatchObject({
      template: "assistant",
      fontFamily: "Lato",
    });
  });

  it("keeps its own saved look across a tab switch and a refetch", async () => {
    const page = setup();
    await tick(50);
    act(() => page.current.updateCustomizationState({ template: "mine" }));
    storedLook().template = "assistant";
    await refocus(); // an outside change lands while the edit still waits
    expect(page.current.customization.template).toBe("mine");
    await tick(700);
    act(() => page.current.setContentType("coverLetter"));
    expect(page.current.customization.template).toBe("letter");
    act(() => page.current.setContentType("resume"));
    await tick(50);
    expect(page.current.customization.template).toBe("mine");
    await refocus();
    expect(page.current.customization.template).toBe("mine");
    expect(storedLook().template).toBe("mine");
  });

  it("undoes only the last edit after taking in text changed elsewhere", async () => {
    const page = setup();
    await tick(50);
    db.resume.contentJson = { ...SAMPLE_BASE_PROFILE, summary: "assistant" };
    await refocus();
    expect(page.current.resume.summary).toBe("assistant");
    act(() => page.current.updateResumeState({ summary: "mine" }));
    await tick(0);
    act(() => page.current.undoResume());
    expect(page.current.resume.summary).toBe("assistant");
  });

  it("does not take its own saved look for an outside change", async () => {
    const page = setup();
    await tick(50);
    act(() => page.current.updateCustomizationState({ template: "mine" }));
    await tick(700);
    const before = page.current.customization;
    await refocus();
    // Same object: a new one remounts the cover letter editor.
    expect(page.current.customization).toBe(before);
  });

  it("does not save a look that was changed and changed back", async () => {
    const page = setup();
    await tick(50);
    act(() => page.current.updateCustomizationState({ template: "mine" }));
    await tick(100);
    act(() => page.current.updateCustomizationState({ template: "old" }));
    await tick(700);
    expect(storedLook().template).toBe("old");
  });

  it("takes in text changed elsewhere under StrictMode too", async () => {
    const page = setup(true);
    await tick(50);
    db.resume.contentJson = { ...SAMPLE_BASE_PROFILE, summary: "assistant" };
    db.coverLetter.contentText = "Dear";
    await refocus();
    expect(page.current.resume.summary).toBe("assistant");
    expect(page.current.coverLetter).toBe("Dear");
  });
});
