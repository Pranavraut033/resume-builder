/**
 * "accent-lead" and "gutter" heading styles: both engines must draw them with
 * the section titles intact, and "gutter" must never be a per-section override.
 * Render approach follows tests/lib/pdf/templateParity.test.tsx.
 */
import { pdf } from "@react-pdf/renderer";
import { render } from "@testing-library/react";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import React from "react";
import { beforeAll, describe, expect, it } from "vitest";

import { buildSections } from "@/components/job-v2/engine/buildSections";
import { TemplateEngine } from "@/components/job-v2/engine/TemplateEngine";
import {
  resolveTemplateConfig,
  TEMPLATE_CONFIG,
} from "@/components/job-v2/engine/templates";
import { TemplateConfig } from "@/components/job-v2/engine/types";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { PDFTemplateEngine } from "@/lib/pdf/PDFTemplateEngine";
import { resolvePDFCustomization } from "@/lib/pdf/resolveStyles";
import {
  DEFAULT_CUSTOMIZATION,
  defaultThemeFromScalars,
  SanitizedCustomization,
  validateCustomization,
} from "@/types/customization";

import { fixture } from "./pdf/parityFixture";

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test-only global polyfill
  (global as any).ResizeObserver = StubResizeObserver;
});

const customization = {
  ...DEFAULT_CUSTOMIZATION,
  template: "modern-minimal",
  fontFamily: "Helvetica",
} as SanitizedCustomization;

const compact = (s: string) => s.replace(/\s+/g, "").toLowerCase();

const oneColumn = (heading: TemplateConfig["heading"]): TemplateConfig => ({
  ...TEMPLATE_CONFIG["modern-minimal"]!,
  columns: 1,
  sectionColumn: undefined,
  columnRatio: undefined,
  heading,
  headingSidebar: undefined,
});

const twoColumn = (heading: TemplateConfig["heading"]): TemplateConfig => ({
  ...TEMPLATE_CONFIG["tech-sidebar"]!,
  heading,
  headingSidebar: heading,
});

function sectionTitles(config: TemplateConfig): string[] {
  return buildSections(fixture, resolveTemplateConfig(config))
    .filter((s) => s.id !== "header" && s.id !== "hobbies")
    .map((s) => s.title);
}

function renderDom(config: TemplateConfig) {
  const { container, unmount } = render(
    <ToastProvider>
      <TemplateEngine
        resume={fixture}
        customization={customization}
        config={config}
      />
    </ToastProvider>
  );
  const headings = Array.from(container.querySelectorAll("h2")).map(
    (h) => h.textContent ?? ""
  );
  const text = container.textContent ?? "";
  unmount();
  return { headings, text };
}

async function renderPdfText(config: TemplateConfig): Promise<string> {
  const styles = resolvePDFCustomization(customization);
  const el = React.createElement(PDFTemplateEngine, {
    resume: fixture,
    styles,
    config,
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = await pdf(el as any).toBuffer();
  const chunks: Buffer[] = [];
  for await (const chunk of buffer as unknown as AsyncIterable<Buffer>) {
    chunks.push(chunk);
  }
  const doc = await getDocument({
    data: new Uint8Array(Buffer.concat(chunks)),
  }).promise;
  let text = "";
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    text += " " + content.items.map((i) => ("str" in i ? i.str : "")).join(" ");
  }
  await doc.destroy();
  return text;
}

describe("accent-lead heading", () => {
  const config = oneColumn("accent-lead");
  const titles = sectionTitles(config);

  it("DOM: splits into two spans but the heading text equals the title", () => {
    const { headings } = renderDom(config);
    for (const title of titles) {
      expect(headings, `missing DOM heading "${title}"`).toContain(title);
    }
  });

  it("DOM: first 3 characters sit in their own span", () => {
    const { container, unmount } = render(
      <ToastProvider>
        <TemplateEngine
          resume={fixture}
          customization={customization}
          config={config}
        />
      </ToastProvider>
    );
    const h2 = Array.from(container.querySelectorAll("h2")).find(
      (h) => h.textContent === titles[0]
    );
    const lead = h2?.querySelector("span > span");
    expect(lead?.textContent).toBe(titles[0].slice(0, 3));
    unmount();
  });

  it("DOM: lead (accent) and remainder (text) spans carry different colours", () => {
    const { container, unmount } = render(
      <ToastProvider>
        <TemplateEngine
          resume={fixture}
          customization={customization}
          config={config}
        />
      </ToastProvider>
    );
    const h2 = Array.from(container.querySelectorAll("h2")).find(
      (h) => h.textContent === titles[0]
    );
    const lead = h2?.querySelector("span > span") as HTMLElement | null;
    const rest = lead?.parentElement as HTMLElement | null;
    expect(lead?.style.color).toBeTruthy();
    expect(rest?.style.color).toBeTruthy();
    expect(lead?.style.color).not.toBe(rest?.style.color);
    unmount();
  });

  it("PDF: every section title is present in order", async () => {
    const text = compact(await renderPdfText(config));
    let cursor = 0;
    for (const title of titles) {
      const idx = text.indexOf(compact(title), cursor);
      expect(idx, `missing PDF heading "${title}"`).toBeGreaterThanOrEqual(0);
      cursor = idx + compact(title).length;
    }
  });
});

describe("gutter heading", () => {
  const config = oneColumn("gutter");
  const titles = sectionTitles(config);

  it("DOM: labels render the intact title in the gutter column", () => {
    const { headings } = renderDom(config);
    for (const title of titles) {
      expect(headings, `missing DOM label "${title}"`).toContain(title);
    }
  });

  it("DOM: label sits in a 22% column beside a 78% content column", () => {
    const { container, unmount } = render(
      <ToastProvider>
        <TemplateEngine
          resume={fixture}
          customization={customization}
          config={config}
        />
      </ToastProvider>
    );
    const h2 = Array.from(container.querySelectorAll("h2")).find(
      (h) => h.textContent === titles[0]
    );
    expect(h2?.parentElement?.className).toContain("w-[22%]");
    expect(h2?.parentElement?.nextElementSibling?.className).toContain(
      "w-[78%]"
    );
    unmount();
  });

  it("PDF: every section label is present in order", async () => {
    const text = compact(await renderPdfText(config));
    let cursor = 0;
    for (const title of titles) {
      const idx = text.indexOf(compact(title), cursor);
      expect(idx, `missing PDF label "${title}"`).toBeGreaterThanOrEqual(0);
      cursor = idx + compact(title).length;
    }
  });

  it("falls back to rule-above in a 2-column template (DOM + PDF)", async () => {
    const two = twoColumn("gutter");
    const { headings } = renderDom(two);
    for (const title of sectionTitles(two)) {
      expect(headings).toContain(title);
    }
    const text = compact(await renderPdfText(two));
    for (const title of sectionTitles(two)) {
      expect(text).toContain(compact(title));
    }
  });
});

describe("gutter is template-level only", () => {
  const withOverride = (headingStyle: string) =>
    ({
      ...DEFAULT_CUSTOMIZATION,
      themeJson: JSON.stringify({
        ...defaultThemeFromScalars(DEFAULT_CUSTOMIZATION),
        perSection: { experience: { headingStyle } },
      }),
    }) as SanitizedCustomization;

  it("validateThemeConfig rejects gutter as a per-section override", () => {
    expect(() => validateCustomization(withOverride("gutter"))).toThrow(
      "gutter is template-only"
    );
  });

  it("still accepts accent-lead as a per-section override", () => {
    expect(() =>
      validateCustomization(withOverride("accent-lead"))
    ).not.toThrow();
  });
});
