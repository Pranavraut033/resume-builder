import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProfileAuditPanel } from "@/components/profile/ProfileAuditPanel";
import { ResumeJSON } from "@/types/resume";

const mockMutate = vi.fn();
const mockUpdate = vi.fn();
let mockHasModel = false;
let mockOnSuccess: ((r: { result: unknown }) => void) | undefined;

vi.mock("@/hooks/useProfileAudit", () => ({
  default: (options: { onSuccess?: (r: { result: unknown }) => void }) => {
    mockOnSuccess = options?.onSuccess;
    return { mutate: mockMutate, isPending: false, isError: false };
  },
}));

vi.mock("@/store/modelStore", () => ({
  useModelStore: (select: (s: { activeModelPair: unknown }) => unknown) =>
    select({ activeModelPair: mockHasModel ? ["custom", "m"] : null }),
}));

const resume: ResumeJSON = {
  header: {
    name: "Jamie Rivera",
    headline: null,
    email: "jamie@example.com",
    phone: null,
    location: "Berlin",
    linkedin: null,
    github: null,
    website: null,
    workAuthorization: null,
    nationality: null,
    dateOfBirth: null,
    photoDataUrl: null,
  },
  summary: "Backend engineer.",
  experience: [
    {
      company: "Acme",
      role: "Engineer",
      startDate: "2020-01",
      endDate: null,
      description: "",
      achievements: ["Responsible for billing", "Ran 3 services"],
    },
  ],
  projects: [],
  skills: [{ name: "Kafka", category: null, tier: null }],
  education: [],
  certifications: [],
  publications: null,
  languages: null,
  volunteer: null,
  awards: null,
  hobbies: null,
  sectionLayout: null,
};

vi.mock("@/contexts/ResumeEditorContext", () => ({
  useResumeEditor: () => ({ resume, updateResumeState: mockUpdate }),
}));

describe("ProfileAuditPanel", () => {
  beforeEach(() => {
    mockMutate.mockReset();
    mockUpdate.mockReset();
    window.localStorage.clear();
    mockHasModel = false;
  });

  it("shows code findings at once with the count in the header, and makes no AI call", () => {
    window.localStorage.setItem("udaan.profileAudit.seen.1", "1");
    render(<ProfileAuditPanel profileId={1} />);
    // phone, education, only-one-bullet is false (2 bullets) -> warnings: phone, education
    expect(
      screen.getByRole("button", {
        name: /Profile check · 2 to fix, 3 optional/,
      })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Profile check/ }));
    expect(screen.getByText("Phone number is missing")).toBeTruthy();
    expect(screen.getByText("No education")).toBeTruthy();
    expect(screen.getByText("No photo")).toBeTruthy();
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("with no model shows the hint and no AI button", () => {
    mockHasModel = false;
    render(<ProfileAuditPanel profileId={1} />);
    expect(
      screen.getByText(
        /Connect your assistant and ask it to audit your profile/
      )
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Settings" }).getAttribute("href")
    ).toBe("/settings#assistant");
    expect(screen.queryByText("Check wording with AI")).toBeNull();
  });

  it("with a model shows the button, calls AI only on click, and Apply edits through the canvas", () => {
    mockHasModel = true;
    render(<ProfileAuditPanel profileId={1} />);
    expect(screen.queryByText(/Connect your assistant/)).toBeNull();
    expect(mockMutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Check wording with AI"));
    expect(mockMutate).toHaveBeenCalledTimes(1);

    act(() =>
      mockOnSuccess?.({
        result: {
          findings: [
            {
              path: "/experience/0/achievements/0",
              severity: "warning",
              title: "Duty without an outcome",
              detail: "Says what, not what changed.",
              question: "What did billing improve?",
              suggestion: "Ran billing",
            },
            {
              path: "/summary",
              severity: "info",
              title: "Summary is generic",
              detail: "Could describe anyone.",
              question: "What are you best at?",
              suggestion: null,
            },
            {
              path: "/experience/0/achievements/1",
              severity: "info",
              title: "Invented client",
              detail: "x",
              question: null,
              suggestion: "Ran 3 services for Siemens",
            },
          ],
        },
      })
    );

    // A question shows as plain text; a suggestion that adds "Siemens" lost
    // its suggestion, so only the clean one can be applied.
    expect(screen.getByText("What are you best at?")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Apply" })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    const [next] = mockUpdate.mock.calls[0];
    expect(next.experience[0].achievements).toEqual([
      "Ran billing",
      "Ran 3 services",
    ]);
    expect(screen.queryByText("Duty without an outcome")).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "Dismiss" })[0]);
    expect(screen.queryByText("Summary is generic")).toBeNull();
  });

  it("opens expanded with the pitch on first visit only", () => {
    const { unmount } = render(<ProfileAuditPanel profileId={7} />);
    expect(
      screen.getByText(
        "Fix these once and every resume starts from a better base."
      )
    ).toBeTruthy();
    expect(window.localStorage.getItem("udaan.profileAudit.seen.7")).toBe("1");
    unmount();

    render(<ProfileAuditPanel profileId={7} />);
    expect(
      screen.queryByText(
        "Fix these once and every resume starts from a better base."
      )
    ).toBeNull();
  });
});
