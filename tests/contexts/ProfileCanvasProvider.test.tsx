import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ProfileCanvasProvider } from "@/contexts/ProfileCanvasProvider";
import { useResumeEditor } from "@/contexts/ResumeEditorContext";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";
import { ResumeJSON } from "@/types/resume";

const resume: ResumeJSON = {
  header: {
    name: "Jane Doe",
    email: "jane@example.com",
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
  summary: "Before",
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

function setup() {
  const onChange = vi.fn();
  const view = renderHook(() => useResumeEditor(), {
    wrapper: ({ children }) => (
      <ProfileCanvasProvider
        resume={resume}
        onChange={onChange}
        customization={DEFAULT_CUSTOMIZATION}
      >
        {children}
      </ProfileCanvasProvider>
    ),
  });
  return { onChange, ...view };
}

describe("ProfileCanvasProvider", () => {
  it("is a resume editor", () => {
    const { result } = setup();
    expect(result.current.contentType).toBe("resume");
    expect(result.current.resume.summary).toBe("Before");
  });

  it("calls onChange with the merged resume", () => {
    const { result, onChange } = setup();

    act(() => result.current.updateResumeState({ summary: "After" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ ...resume, summary: "After" });
    expect(result.current.resume.summary).toBe("After");
  });

  it("composes two edits made in the same tick", () => {
    const { result, onChange } = setup();

    act(() => {
      result.current.updateResumeState({ summary: "A" });
      result.current.updateResumeState({ hobbies: ["chess"] });
    });

    expect(onChange).toHaveBeenLastCalledWith({
      ...resume,
      summary: "A",
      hobbies: ["chess"],
    });
  });

  it("undo restores the previous value and redo replays it", () => {
    const { result, onChange } = setup();

    act(() => result.current.updateResumeState({ summary: "After" }));
    act(() => result.current.undoResume());

    expect(result.current.resume.summary).toBe("Before");
    expect(onChange).toHaveBeenLastCalledWith(resume);

    act(() => result.current.redoResume());
    expect(result.current.resume.summary).toBe("After");
  });

  it("ignores look updates without throwing", () => {
    const { result, onChange } = setup();

    expect(() =>
      act(() => result.current.updateCustomizationState({ fontSize: "large" }))
    ).not.toThrow();
    expect(result.current.customization).toEqual(DEFAULT_CUSTOMIZATION);
    expect(onChange).not.toHaveBeenCalled();
  });
});
