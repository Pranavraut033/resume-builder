import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TemplateConfig } from "@/components/job-v2/engine/types";
import {
  AVAILABLE_COVER_LETTER_TEMPLATES,
  AVAILABLE_TEMPLATES,
  LEGACY_COVER_LETTER_ALIASES,
  LEGACY_TEMPLATE_ALIASES,
} from "@/types/customization";

import type {
  TemplateType,
  SanitizedCustomization,
} from "@/types/customization";
import type { ResumeJSON } from "@/types/resume";

const toBlob = vi.fn();
const pdf = vi.fn((_el?: unknown) => ({ toBlob }));

vi.mock("@react-pdf/renderer", () => ({ pdf }));

vi.mock("@/lib/pdf/resolveStyles", () => ({
  resolvePDFCustomization: vi.fn(() => ({ fontFamily: "Inter" })),
}));

const mockTemplateConfig: Partial<Record<TemplateType, TemplateConfig>> = {
  "modern-minimal": { columns: 1, heading: "underline" },
  "compact-modern": { columns: 1, heading: "plain" },
  "tech-sidebar": { columns: 2, heading: "uppercase" },
  "european-modern": { columns: 2, heading: "rule-above" },
};
vi.mock("@/components/job-v2/engine/templates", () => ({
  TEMPLATE_CONFIG: mockTemplateConfig,
}));

function markerComponent(name: string) {
  const Component = () => null;
  Component.displayName = name;
  return Component;
}

vi.mock("@/lib/pdf/PDFTemplateEngine", () => ({
  PDFTemplateEngine: markerComponent("PDFTemplateEngine"),
}));
vi.mock("@/lib/pdf/templates/TechSidebarCoverLetterPDF", () => ({
  TechSidebarCoverLetterPDF: markerComponent("TechSidebarCoverLetterPDF"),
}));
vi.mock("@/lib/pdf/templates/BusinessProfessionalCoverLetterPDF", () => ({
  BusinessProfessionalCoverLetterPDF: markerComponent(
    "BusinessProfessionalCoverLetterPDF"
  ),
}));
vi.mock("@/lib/pdf/templates/CompactModernCoverLetterPDF", () => ({
  CompactModernCoverLetterPDF: markerComponent("CompactModernCoverLetterPDF"),
}));
vi.mock("@/lib/pdf/templates/CreativeModernCoverLetterPDF", () => ({
  CreativeModernCoverLetterPDF: markerComponent("CreativeModernCoverLetterPDF"),
}));

const { COVER_LETTER_TEMPLATE_MAP, generateCoverLetterPDF, generateResumePDF } =
  await import("@/lib/pdfExport");
const { PDFTemplateEngine } = await import("@/lib/pdf/PDFTemplateEngine");
const { TechSidebarCoverLetterPDF } =
  await import("@/lib/pdf/templates/TechSidebarCoverLetterPDF");
const { BusinessProfessionalCoverLetterPDF } =
  await import("@/lib/pdf/templates/BusinessProfessionalCoverLetterPDF");
const { CompactModernCoverLetterPDF } =
  await import("@/lib/pdf/templates/CompactModernCoverLetterPDF");
const { CreativeModernCoverLetterPDF } =
  await import("@/lib/pdf/templates/CreativeModernCoverLetterPDF");

const resume = {} as ResumeJSON;
const blob = new Blob(["fake"]);

function customization(template: string, coverLetterTemplate?: string) {
  return {
    template,
    coverLetterTemplate: coverLetterTemplate ?? null,
  } as unknown as SanitizedCustomization;
}

type RenderedEl = {
  type: unknown;
  props: { config: TemplateConfig; styles: { fontFamily: string } };
};
const renderedAt = (i = 0) => pdf.mock.calls[i][0] as RenderedEl;

async function coverLetterFor(template: string, coverLetterTemplate?: string) {
  pdf.mockClear();
  await generateCoverLetterPDF(
    "cover letter text",
    resume,
    customization(template, coverLetterTemplate),
    "c.pdf"
  );
  return renderedAt().type;
}

beforeEach(() => {
  vi.clearAllMocks();
  toBlob.mockResolvedValue(blob);
  pdf.mockImplementation(() => ({ toBlob }));
  global.URL.createObjectURL = vi.fn(() => "blob:mock-url");
  global.URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

describe("generateResumePDF", () => {
  it("renders via PDFTemplateEngine for a template with a config and triggers a download", async () => {
    await generateResumePDF(resume, customization("modern-minimal"), "r.pdf");

    const el = pdf.mock.calls[0][0] as {
      type: unknown;
      props: { styles: { fontFamily: string } };
    };
    expect(el.type).toBe(PDFTemplateEngine);
    expect(global.URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
  });

  it("renders an unknown template id through the engine with the default config", async () => {
    await generateResumePDF(resume, customization("not-a-template"), "r.pdf");

    const el = renderedAt();
    expect(el.type).toBe(PDFTemplateEngine);
    expect(el.props.config).toBe(mockTemplateConfig["modern-minimal"]);
  });

  it.each(Object.entries(LEGACY_TEMPLATE_ALIASES))(
    "renders retired id %s with %s's config",
    async (legacy, target) => {
      await generateResumePDF(resume, customization(legacy), "r.pdf");

      const el = renderedAt();
      expect(el.type).toBe(PDFTemplateEngine);
      expect(el.props.config).toBe(mockTemplateConfig[target]);
    }
  );

  it("retries with Helvetica when the first render throws a RangeError", async () => {
    toBlob
      .mockRejectedValueOnce(new RangeError("bad font subset"))
      .mockResolvedValueOnce(blob);

    await generateResumePDF(resume, customization("modern-minimal"), "r.pdf");

    expect(toBlob).toHaveBeenCalledTimes(2);
    const secondEl = pdf.mock.calls[1][0] as {
      type: unknown;
      props: { styles: { fontFamily: string } };
    };
    expect(secondEl.props.styles.fontFamily).toBe("Helvetica");
  });

  it("propagates a non-RangeError without retrying", async () => {
    toBlob.mockRejectedValueOnce(new Error("network down"));

    await expect(
      generateResumePDF(resume, customization("modern-minimal"), "r.pdf")
    ).rejects.toThrow("network down");
    expect(toBlob).toHaveBeenCalledTimes(1);
  });

  it("retries with Helvetica when the first render throws an unregistered-font Error", async () => {
    toBlob
      .mockRejectedValueOnce(new Error("Font family not registered: Georgia"))
      .mockResolvedValueOnce(blob);

    await generateResumePDF(resume, customization("modern-minimal"), "r.pdf");

    expect(toBlob).toHaveBeenCalledTimes(2);
    const secondEl = pdf.mock.calls[1][0] as {
      type: unknown;
      props: { styles: { fontFamily: string } };
    };
    expect(secondEl.props.styles.fontFamily).toBe("Helvetica");
  });
});

describe("generateCoverLetterPDF", () => {
  it("resolves styles with fit disabled so the resume's fit-to-page scale never applies", async () => {
    const { resolvePDFCustomization } = await import("@/lib/pdf/resolveStyles");
    const c = customization("modern-minimal");

    await generateCoverLetterPDF("cover letter text", resume, c, "c.pdf");

    expect(resolvePDFCustomization).toHaveBeenCalledWith(c, { fit: false });
  });

  it("uses the template-specific cover letter component", async () => {
    await generateCoverLetterPDF(
      "cover letter text",
      resume,
      customization("tech-sidebar"),
      "c.pdf"
    );

    const el = pdf.mock.calls[0][0] as {
      type: unknown;
      props: { styles: { fontFamily: string } };
    };
    expect(el.type).toBe(TechSidebarCoverLetterPDF);
  });

  it("keeps the sidebar letter for euro-sidebar rows with no coverLetterTemplate", async () => {
    expect(await coverLetterFor("euro-sidebar")).toBe(
      TechSidebarCoverLetterPDF
    );
  });

  it("prefers an explicit coverLetterTemplate over the resume template", async () => {
    expect(await coverLetterFor("tech-sidebar", "creative-modern")).toBe(
      CreativeModernCoverLetterPDF
    );
  });

  it.each([
    ["academic-serif", BusinessProfessionalCoverLetterPDF],
    ["elegant-timeline", BusinessProfessionalCoverLetterPDF],
    ["modern-minimal", CompactModernCoverLetterPDF],
    ["bjet-professional", CompactModernCoverLetterPDF],
    ["two-tone", CreativeModernCoverLetterPDF],
  ])(
    "maps a stored retired coverLetterTemplate %s to its survivor",
    async (stored, expected) => {
      expect(await coverLetterFor("tech-sidebar", stored)).toBe(expected);
    }
  );

  it.each([
    ["business-professional", BusinessProfessionalCoverLetterPDF], // classic
    ["compact-modern", CompactModernCoverLetterPDF], // compact
    ["swiss-grid", CompactModernCoverLetterPDF], // structured
    ["modern-minimal", CompactModernCoverLetterPDF], // modern
    ["tech-sidebar", TechSidebarCoverLetterPDF], // modern, own sidebar letter
    ["bold-band", CreativeModernCoverLetterPDF], // expressive
  ])(
    "defaults %s's cover letter by its category",
    async (template, expected) => {
      expect(await coverLetterFor(template)).toBe(expected);
    }
  );

  it("resolves every resume id (live and retired) to one of the 4 cover letters", async () => {
    const survivors = new Set(Object.values(COVER_LETTER_TEMPLATE_MAP));
    expect(survivors.size).toBe(4);
    expect(AVAILABLE_COVER_LETTER_TEMPLATES).toHaveLength(4);
    const ids = [
      ...AVAILABLE_TEMPLATES.map((t) => t.id),
      ...Object.keys(LEGACY_TEMPLATE_ALIASES),
      ...Object.keys(LEGACY_COVER_LETTER_ALIASES),
      "not-a-template",
    ];
    for (const id of ids) {
      expect(survivors.has((await coverLetterFor(id)) as never)).toBe(true);
    }
  });

  it("threads jobDetails through to the template so it can pick a region-appropriate date format", async () => {
    const jobDetails = {
      location: { country: "Germany" },
    } as unknown as Parameters<typeof generateCoverLetterPDF>[4];

    await generateCoverLetterPDF(
      "cover letter text",
      resume,
      customization("tech-sidebar"),
      "c.pdf",
      jobDetails
    );

    const el = pdf.mock.calls[0][0] as { props: { jobDetails: unknown } };
    expect(el.props.jobDetails).toBe(jobDetails);
  });

  it("defaults an unknown template id to the Compact letter", async () => {
    expect(await coverLetterFor("not-a-template")).toBe(
      CompactModernCoverLetterPDF
    );
  });

  it("retries with Helvetica when the first render throws a RangeError", async () => {
    toBlob
      .mockRejectedValueOnce(new RangeError("bad font subset"))
      .mockResolvedValueOnce(blob);

    await generateCoverLetterPDF(
      "cover letter text",
      resume,
      customization("tech-sidebar"),
      "c.pdf"
    );

    expect(toBlob).toHaveBeenCalledTimes(2);
    const secondEl = pdf.mock.calls[1][0] as {
      type: unknown;
      props: { styles: { fontFamily: string } };
    };
    expect(secondEl.props.styles.fontFamily).toBe("Helvetica");
  });

  it("propagates a non-RangeError without retrying", async () => {
    toBlob.mockRejectedValueOnce(new Error("network down"));

    await expect(
      generateCoverLetterPDF(
        "cover letter text",
        resume,
        customization("tech-sidebar"),
        "c.pdf"
      )
    ).rejects.toThrow("network down");
    expect(toBlob).toHaveBeenCalledTimes(1);
  });

  it("retries with Helvetica when the first render throws an unregistered-font Error", async () => {
    toBlob
      .mockRejectedValueOnce(new Error("Font family not registered: Georgia"))
      .mockResolvedValueOnce(blob);

    await generateCoverLetterPDF(
      "cover letter text",
      resume,
      customization("tech-sidebar"),
      "c.pdf"
    );

    expect(toBlob).toHaveBeenCalledTimes(2);
    const secondEl = pdf.mock.calls[1][0] as {
      type: unknown;
      props: { styles: { fontFamily: string } };
    };
    expect(secondEl.props.styles.fontFamily).toBe("Helvetica");
  });
});
