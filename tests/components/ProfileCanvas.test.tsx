import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { DocumentCanvas } from "@/components/job-v2/DocumentCanvas";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { ProfileCanvasProvider } from "@/contexts/ProfileCanvasProvider";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";
import { ResumeJSON } from "@/types/resume";

// jsdom has no ResizeObserver; it never fires here, so the page renders as one.
class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test-only global polyfill
  (global as any).ResizeObserver = StubResizeObserver;
});

const emptyProfile: ResumeJSON = {
  header: {
    name: "",
    email: "",
    phone: null,
    headline: "",
    location: null,
    linkedin: null,
    github: null,
    website: null,
    workAuthorization: null,
    nationality: null,
    dateOfBirth: null,
    photoDataUrl: null,
  },
  summary: "",
  experience: [],
  projects: [],
  skills: [],
  education: [],
  certifications: [],
  publications: [],
  languages: [],
  volunteer: [],
  awards: [],
  hobbies: [],
  sectionLayout: null,
};

function renderCanvas(onChange = vi.fn()) {
  render(
    <ToastProvider>
      <ProfileCanvasProvider
        resume={emptyProfile}
        onChange={onChange}
        customization={DEFAULT_CUSTOMIZATION}
      >
        <DocumentCanvas />
      </ProfileCanvasProvider>
    </ToastProvider>
  );
  return onChange;
}

describe("profile canvas with an empty profile", () => {
  it("offers an Add placeholder for every empty list section", () => {
    renderCanvas();

    for (const label of [
      "+ Add experience",
      "+ Add education",
      "+ Add a project",
      "+ Add a certification",
      "+ Add a publication",
      "+ Add volunteer experience",
      "+ Add an award",
    ]) {
      expect(
        screen.getAllByRole("button", { name: label }).length
      ).toBeGreaterThan(0);
    }
  });

  it("keeps summary, skills and every header field editable", () => {
    renderCanvas();

    for (const text of [
      "Your Name",
      "Professional headline",
      "email@example.com",
      "Phone",
      "Location",
      "LinkedIn URL",
      "GitHub URL",
      "Website URL",
      "Work authorization",
      "Nationality",
      "Date of birth",
      "Write a short professional summary…",
      "+ Add skills",
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByText("+ Photo").length).toBeGreaterThan(0);
  });

  it("clicking a placeholder inserts one empty item", () => {
    const onChange = renderCanvas();

    fireEvent.click(
      screen.getAllByRole("button", { name: "+ Add experience" })[0]
    );

    expect(onChange).toHaveBeenCalledTimes(1);
    const saved: ResumeJSON = onChange.mock.calls[0][0];
    expect(saved.experience).toHaveLength(1);
    expect(saved.experience[0]).toMatchObject({ company: "", role: "" });
    expect(saved.education).toHaveLength(0);
  });
});
