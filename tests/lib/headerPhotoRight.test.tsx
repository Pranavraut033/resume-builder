import { render } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";

import { TemplateEngine } from "@/components/job-v2/engine/TemplateEngine";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { DEFAULT_CUSTOMIZATION } from "@/types/customization";
import { ResumeJSON } from "@/types/resume";

import type { TemplateConfig } from "@/components/job-v2/engine/types";

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test-only global polyfill
  (global as any).ResizeObserver = StubResizeObserver;
});

const PHOTO = "data:image/png;base64,iVBORw0KGgo=";

const resumeWith = (photoDataUrl: string | null): ResumeJSON => ({
  header: {
    name: "Jane Doe",
    headline: "Senior Software Engineer",
    email: "jane@example.com",
    phone: "555-0100",
    location: "Berlin",
    linkedin: null,
    github: "https://github.com/janedoe",
    website: null,
    workAuthorization: null,
    nationality: null,
    dateOfBirth: null,
    photoDataUrl,
  },
  summary: "",
  experience: [],
  projects: [],
  skills: [],
  education: [],
  certifications: [],
  publications: null,
  languages: null,
  volunteer: null,
  awards: null,
  hobbies: null,
  sectionLayout: null,
});

const config: TemplateConfig = {
  columns: 1,
  heading: "plain",
  header: "photo-right",
};

function renderHeader(photoDataUrl: string | null) {
  const { container } = render(
    <ToastProvider>
      <TemplateEngine
        resume={resumeWith(photoDataUrl)}
        customization={DEFAULT_CUSTOMIZATION}
        config={config}
      />
    </ToastProvider>
  );
  return container.querySelector("header") as HTMLElement;
}

describe("photo-right header", () => {
  it("draws a thin rule and no fill", () => {
    const header = renderHeader(PHOTO);
    expect(header.className).toMatch(/\bborder-b\b/);
    expect(header.className).not.toMatch(/border-b-2|rounded-md/);
    expect(header.style.backgroundColor).toBe("");
  });

  it("renders labels and values in the details table", () => {
    const header = renderHeader(PHOTO);
    const text = header.textContent ?? "";
    for (const label of ["Email", "Phone", "Location", "GitHub"]) {
      expect(text).toContain(label);
    }
    // Absent fields get no row.
    expect(text).not.toContain("LinkedIn");
    expect(text).not.toContain("Website");
    expect(text).toContain("jane@example.com");
    expect(text).toContain("555-0100");
    expect(text).toContain("Berlin");
    const label = Array.from(header.querySelectorAll("span")).find(
      (el) => el.textContent === "Email"
    ) as HTMLElement;
    expect(label.className).toContain("w-[75px]");
    expect(label.className).toContain("text-right");
  });

  it("places a portrait photo after the name/headline stack", () => {
    const header = renderHeader(PHOTO);
    const img = header.querySelector("img") as HTMLElement;
    expect(img).not.toBeNull();
    expect(img.className).toContain("h-30");
    expect(img.className).toContain("w-24");
    const stack = header.querySelector("h1")?.parentElement as HTMLElement;
    expect(stack.className).toContain("flex-1");
    expect(stack.parentElement?.lastElementChild?.contains(img)).toBe(true);
    expect(header.textContent).toContain("Jane Doe");
    expect(header.textContent).toContain("Senior Software Engineer");
  });

  it("keeps the table full width when there is no photo", () => {
    const header = renderHeader(null);
    expect(header.querySelector("img")).toBeNull();
    const stack = header.querySelector("h1")?.parentElement as HTMLElement;
    expect(stack.className).toContain("flex-1");
    expect(stack.parentElement?.children).toHaveLength(1);
    expect(header.textContent).toContain("jane@example.com");
    expect(header.textContent).toContain("555-0100");
  });
});
